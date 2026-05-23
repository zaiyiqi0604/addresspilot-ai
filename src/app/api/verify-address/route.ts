import { Type, type Schema } from "@google/genai";
import { NextResponse } from "next/server";
import {
  assertApiSecret,
  assertVerifyRateLimit,
} from "@/lib/apiRouteGuards";
import { generateAddressJsonWithAdk, resolveAdkAuthMode } from "@/lib/adkAddressAgent";
import { buildAnalysisResultFromModel, buildWithheldAnalysisResult } from "@/lib/mockProcessor";
import { parseModelJson, salvageModelFields } from "@/lib/parseModelJson";
import { redactAddressForLog } from "@/lib/redactLog";

export const runtime = "nodejs";

/** @google/generative-ai throws GoogleGenerativeAIFetchError with numeric `status`. */
function geminiFetchStatus(e: unknown): number | undefined {
  if (!e || typeof e !== "object") return undefined;
  const s = (e as { status?: unknown }).status;
  return typeof s === "number" && Number.isFinite(s) ? s : undefined;
}

const addressResponseSchema: Schema = {
  type: Type.OBJECT,
  required: ["correctedAddress", "riskLevel", "confidence", "notes", "changes", "withholdCorrection"],
  properties: {
    withholdCorrection: {
      type: Type.BOOLEAN,
      description:
        "True if suburb/locality is NOT a recognized Australian place, appears fictitious, or cannot be verified — then correctedAddress MUST be \"\" and changes MUST be []. Never output a guessed or improved address in that case.",
    },
    correctedAddress: {
      type: Type.STRING,
      description:
        "Normalized Australian address (street line + suburb STATE postcode) ONLY when withholdCorrection is false. When withholdCorrection is true, must be exactly empty string.",
    },
    riskLevel: {
      type: Type.STRING,
      format: "enum" as const,
      enum: ["LOW", "ATTENTION", "HIGH"],
      description: "Delivery risk tier after verification.",
    },
    confidence: {
      type: Type.NUMBER,
      description: "0–100 confidence that the corrected address is deliverable and internally consistent.",
    },
    notes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "Max 5 bullets. EACH note must be a SINGLE LINE (no raw line breaks inside the string; use spaces). Max ~160 characters per note.",
    },
    changes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["label", "before", "after"],
        properties: {
          label: { type: Type.STRING },
          before: { type: Type.STRING },
          after: { type: Type.STRING },
        },
      },
      description:
        "Non-empty only when withholdCorrection is false. Must be [] when withholdCorrection is true.",
    },
  },
};

const SYSTEM_INSTRUCTION = `You are an expert Australian postal address validator for shipping labels.

Goals:
1. Fix spelling, casing, and structure using Australian geography (suburbs, states, postcodes)—not postcode-to-state lookup tables alone. Example: Matraville with postcode 2036 is in NSW; "Victoria" as a state here is wrong even if the postcode is valid elsewhere.
2. Output a clean multi-line address:
   - Line 1: Street address in Title Case. Expand street-type abbreviations to full words when they are clearly street types (Ave/Avenue → Avenue, St → Street, Rd → Road, Dr → Drive, Ct → Court, Pl → Place, Blvd → Boulevard, Pde → Parade).
   - Final line: Suburb (Title Case) + single space + state abbreviation (NSW, VIC, QLD, SA, WA, TAS, NT, ACT) + single space + 4-digit postcode.
3. If the input mixes multiple countries or is too ambiguous, set riskLevel to ATTENTION or HIGH, lower confidence, and explain in notes.
4. "changes" should list meaningful corrections (wrong state, suburb spelling, street expansion), not trivial punctuation unless it affects delivery.
5. JSON only: use \\n inside "correctedAddress" for line breaks between address lines only. Do not put raw line breaks inside any JSON string. Escape double quotes inside strings as \\".
6. Every entry in "notes" must be ONE line of plain text: no newline characters inside the string (only spaces). Keep each note short.
7. If the suburb/locality is not a recognized Australian place, looks misspelled beyond reliable correction, or appears fictitious: set withholdCorrection to true, correctedAddress to \"\", changes to [], use HIGH or ATTENTION and low confidence, and explain in notes. Do NOT invent a corrected or improved address.

Respond only with JSON matching the requested schema.`;

const HACKATHON_REQUIRED_HELP =
  "For hackathon compliance, run ADK on Google Cloud auth: set GOOGLE_GENAI_USE_VERTEXAI=true plus GOOGLE_CLOUD_PROJECT/GOOGLE_CLOUD_LOCATION and deploy on GCP.";

export async function POST(req: Request) {
  const secretDenied = assertApiSecret(req);
  if (secretDenied) return secretDenied;
  const rateDenied = assertVerifyRateLimit(req);
  if (rateDenied) return rateDenied;

  const strictMode = process.env.HACKATHON_STRICT_MODE?.trim() === "true";
  const key = process.env.GEMINI_API_KEY?.trim();
  const auth = resolveAdkAuthMode();

  if (strictMode && !auth.useVertex) {
    return NextResponse.json(
      {
        error:
          "HACKATHON_STRICT_MODE is enabled: this endpoint requires Vertex AI auth (GOOGLE_GENAI_USE_VERTEXAI=true).",
        code: "HACKATHON_VERTEX_REQUIRED",
        hint: HACKATHON_REQUIRED_HELP,
      },
      { status: 503 },
    );
  }

  if (auth.useVertex && !auth.project) {
    return NextResponse.json(
      {
        error:
          "GOOGLE_GENAI_USE_VERTEXAI=true but GOOGLE_CLOUD_PROJECT is missing. Set project/location for ADK Vertex auth.",
        code: "NO_VERTEX_PROJECT",
        hint: HACKATHON_REQUIRED_HELP,
      },
      { status: 503 },
    );
  }

  if (!auth.useVertex && !key) {
    return NextResponse.json(
      {
        error: "Server missing GEMINI_API_KEY. Add it to .env.local for live Gemini validation.",
        code: "NO_API_KEY",
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const address = typeof body === "object" && body !== null && "address" in body ? String((body as { address: unknown }).address ?? "") : "";

  if (!address.trim()) {
    return NextResponse.json({ error: "Field \"address\" is required." }, { status: 400 });
  }

  if (address.length > 8000) {
    return NextResponse.json({ error: "Address too long (max 8000 chars)." }, { status: 400 });
  }

  const modelName =
    process.env.GOOGLE_AI_MODEL?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    "gemini-2.0-flash";

  try {
    const prompt = `Normalize this shipping address for Australia. Preserve intent; infer missing details only when highly likely.\n\n<<<ADDRESS\n${address}\nADDRESS>>>`;
    const text = await generateAddressJsonWithAdk({
      apiKey: key,
      modelName,
      prompt,
      systemInstruction: SYSTEM_INSTRUCTION,
      responseSchema: addressResponseSchema,
    });

    let parsed: Record<string, unknown>;
    try {
      parsed = parseModelJson(text);
    } catch (parseErr) {
      const salvaged = salvageModelFields(text);
      if (salvaged) {
        console.warn("[verify-address] salvaged partial JSON after parse failure", parseErr);
        parsed = salvaged;
      } else {
        console.error(
          "[verify-address] JSON parse failed",
          redactAddressForLog(address),
          parseErr instanceof Error ? parseErr.message : parseErr,
          `modelOutputLen=${text.length}`,
        );
        const analysis = buildWithheldAnalysisResult(
          address,
          [
            "Model returned invalid JSON; no corrected address is shown.",
            "Retry the request to run full verification again.",
          ],
          "ATTENTION",
          25,
          "gemini",
        );
        return NextResponse.json({
          result: analysis,
          meta: { engine: "adk", authMode: auth.mode, strictMode },
        });
      }
    }

    const withhold = parsed.withholdCorrection === true;
    const corrected = String(parsed.correctedAddress ?? "").trim();

    if (withhold) {
      const analysis = buildWithheldAnalysisResult(address, parsed.notes, parsed.riskLevel, parsed.confidence, "gemini");
      return NextResponse.json({
        result: analysis,
        meta: { engine: "adk", authMode: auth.mode, strictMode },
      });
    }

    if (!corrected) {
      const analysis = buildWithheldAnalysisResult(
        address,
        Array.isArray(parsed.notes) && parsed.notes.length > 0
          ? parsed.notes
          : ["No verifiable corrected address returned — treating as unverified."],
        parsed.riskLevel,
        parsed.confidence ?? 40,
        "gemini",
      );
      return NextResponse.json({
        result: analysis,
        meta: { engine: "adk", authMode: auth.mode, strictMode },
      });
    }

    const changesRaw = parsed.changes;
    const changesArr = Array.isArray(changesRaw)
      ? changesRaw.filter(
          (c): c is { label: string; before: string; after: string } =>
            !!c && typeof c === "object" && "label" in c && "before" in c && "after" in c,
        )
      : [];

    const analysis = buildAnalysisResultFromModel(
      address,
      corrected,
      changesArr.map((c) => ({
        label: String(c.label),
        before: String(c.before),
        after: String(c.after),
      })),
      parsed.riskLevel,
      parsed.confidence,
      parsed.notes,
      "gemini",
    );

    return NextResponse.json({
      result: analysis,
      meta: { engine: "adk", authMode: auth.mode, strictMode },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Gemini request failed.";
    const status = geminiFetchStatus(e);
    console.error("[verify-address]", redactAddressForLog(address), e instanceof Error ? e.message : e);

    const lower = message.toLowerCase();
    const billingLike =
      lower.includes("billing") && (lower.includes("enable") || message.includes("403"));
    if (billingLike) {
      return NextResponse.json(
        {
          error:
            "Vertex AI requires billing enabled on your Google Cloud project. Enable billing in GCP console, wait a few minutes, then retry.",
          code: "GCP_BILLING_REQUIRED",
        },
        { status: 503 },
      );
    }
    const quotaLike =
      status === 429 ||
      message.includes("429") ||
      lower.includes("quota") ||
      lower.includes("too many requests") ||
      lower.includes("resource exhausted");

    if (quotaLike) {
      return NextResponse.json(
        {
          error:
            "Gemini API rate limit or quota exceeded. Wait ~30s, try another model in GOOGLE_AI_MODEL, or check billing / free tier limits.",
          code: "GEMINI_QUOTA",
        },
        { status: 429, headers: { "Retry-After": "30" } },
      );
    }

    const overloaded =
      status === 503 ||
      message.includes("503") ||
      lower.includes("service unavailable") ||
      lower.includes("high demand") ||
      lower.includes("overloaded") ||
      lower.includes("try again later");

    if (overloaded) {
      return NextResponse.json(
        {
          error:
            "Gemini is temporarily overloaded or unavailable. Retry in a minute, or set GOOGLE_AI_MODEL to another model.",
          code: "GEMINI_OVERLOADED",
        },
        { status: 503, headers: { "Retry-After": "60" } },
      );
    }

    const vertexNoText =
      message.includes("Empty model response from Vertex AI") ||
      message.startsWith("Empty model response from Vertex");
    if (vertexNoText) {
      return NextResponse.json(
        { error: message, code: "VERTEX_NO_RESPONSE" },
        { status: 502 },
      );
    }

    return NextResponse.json({ error: message, code: "GEMINI_ERROR" }, { status: 502 });
  }
}
