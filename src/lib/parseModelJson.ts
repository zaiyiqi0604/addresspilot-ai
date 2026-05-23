import { jsonrepair } from "jsonrepair";

/**
 * Gemini sometimes returns JSON with code fences, or breaks JSON by putting raw
 * newlines inside "notes" strings. Try strict parse, then jsonrepair, then
 * brace-slice + repair.
 */
export function parseModelJson(raw: string): Record<string, unknown> {
  let s = raw.trim();

  if (s.startsWith("```")) {
    const firstNl = s.indexOf("\n");
    const body = firstNl >= 0 ? s.slice(firstNl + 1) : s.slice(3);
    const close = body.lastIndexOf("```");
    s = (close >= 0 ? body.slice(0, close) : body).trim();
  }

  const tryParse = (chunk: string): Record<string, unknown> => {
    const v = JSON.parse(chunk) as unknown;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      return v as Record<string, unknown>;
    }
    throw new SyntaxError("Root JSON must be an object");
  };

  const parseWithRepair = (chunk: string): Record<string, unknown> => {
    try {
      return tryParse(chunk);
    } catch {
      return tryParse(jsonrepair(chunk));
    }
  };

  try {
    return parseWithRepair(s);
  } catch {
    const start = s.indexOf("{");
    const end = s.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return parseWithRepair(s.slice(start, end + 1));
    }
    throw new SyntaxError("Unterminated or non-object JSON from model");
  }
}

/**
 * Last resort: never surface a speculative corrected address (JSON was invalid).
 */
export function salvageModelFields(text: string): Record<string, unknown> | null {
  if (!text.includes("{") || !text.includes("riskLevel")) {
    return null;
  }

  const riskMatch = text.match(/"riskLevel"\s*:\s*"(LOW|ATTENTION|HIGH)"/);
  const confMatch = text.match(/"confidence"\s*:\s*(\d+(?:\.\d+)?)/);

  return {
    correctedAddress: "",
    withholdCorrection: true,
    riskLevel: riskMatch?.[1] ?? "ATTENTION",
    confidence: confMatch ? Number(confMatch[1]) : 40,
    notes: [
      "Model output could not be parsed reliably; no corrected address is shown. Please retry.",
    ],
    changes: [],
  };
}
