import fs from "node:fs";
import path from "node:path";

import {
  Gemini,
  InMemoryRunner,
  LlmAgent,
  isFinalResponse,
  stringifyContent,
} from "@google/adk";
import type { Schema } from "@google/genai";

/** LlmResponse fields propagated on ADK events when the API returns no text parts. */
function formatLlmApiError(event: { errorCode?: unknown; errorMessage?: unknown }): string | undefined {
  const code = event.errorCode;
  const msg = event.errorMessage;
  const codeStr = code !== undefined && code !== null && code !== "" ? String(code) : "";
  const msgStr = typeof msg === "string" && msg.trim() ? msg.trim() : "";
  if (codeStr && msgStr) return `${codeStr}: ${msgStr}`;
  if (msgStr) return msgStr;
  if (codeStr) return codeStr;
  return undefined;
}

type VerifyWithAdkParams = {
  apiKey?: string;
  modelName: string;
  prompt: string;
  systemInstruction: string;
  responseSchema: Schema;
};

function getProjectRootServiceAccountBasename(): string {
  return process.env.VERTEX_SERVICE_ACCOUNT_FILENAME?.trim() || "addresspilot-hackathon-e5120a290b40.json";
}

/**
 * If GOOGLE_APPLICATION_CREDENTIALS is unset, point it at the known hackathon key in cwd
 * so Vertex ADK works without shell env on Windows/macOS/Linux.
 */
function ensureProjectRootServiceAccountCredentials(): void {
  const existing = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (existing) return;
  const candidate = path.join(process.cwd(), getProjectRootServiceAccountBasename());
  try {
    if (fs.existsSync(candidate)) {
      process.env.GOOGLE_APPLICATION_CREDENTIALS = candidate;
    }
  } catch {
    // ignore
  }
}

function readVertexConfig() {
  const useVertex = process.env.GOOGLE_GENAI_USE_VERTEXAI?.trim() === "true";
  const project = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || "us-central1";
  return { useVertex, project, location };
}

/** Best-effort: detect files ADC typically uses (service account path or gcloud user ADC). */
function hasLikelyVertexApplicationCredentials(): boolean {
  ensureProjectRootServiceAccountCredentials();
  const sa = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (sa) {
    try {
      return fs.existsSync(sa);
    } catch {
      return false;
    }
  }
  const appData = process.env.APPDATA?.trim();
  const candidates = [
    appData ? path.join(appData, "gcloud", "application_default_credentials.json") : "",
    process.env.USERPROFILE?.trim()
      ? path.join(process.env.USERPROFILE.trim(), ".config", "gcloud", "application_default_credentials.json")
      : "",
    process.env.HOME?.trim()
      ? path.join(process.env.HOME.trim(), ".config", "gcloud", "application_default_credentials.json")
      : "",
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return true;
    } catch {
      // ignore
    }
  }
  return false;
}

export function resolveAdkAuthMode() {
  ensureProjectRootServiceAccountCredentials();
  const strict = process.env.HACKATHON_STRICT_MODE?.trim() === "true";
  const cfg = readVertexConfig();
  let useVertex = cfg.useVertex;
  const { project, location } = cfg;
  const apiKeyPresent = Boolean(process.env.GEMINI_API_KEY?.trim());

  if (useVertex && !strict && apiKeyPresent && !hasLikelyVertexApplicationCredentials()) {
    console.warn(
      "[ADK] GOOGLE_GENAI_USE_VERTEXAI=true but no Application Default Credentials found; using GEMINI_API_KEY (Google AI). For Vertex locally, run `gcloud auth application-default login` or set GOOGLE_APPLICATION_CREDENTIALS.",
    );
    useVertex = false;
  }

  return {
    mode: useVertex ? ("vertex" as const) : ("apiKey" as const),
    useVertex,
    project,
    location,
  };
}

export async function generateAddressJsonWithAdk({
  apiKey,
  modelName,
  prompt,
  systemInstruction,
  responseSchema,
}: VerifyWithAdkParams): Promise<string> {
  const { useVertex, project, location } = resolveAdkAuthMode();
  const llm = new Gemini({
    model: modelName,
    apiKey,
    vertexai: useVertex,
    project: useVertex ? project : undefined,
    location: useVertex ? location : undefined,
  });

  const agent = new LlmAgent({
    name: "address-verifier-adk",
    model: llm,
    instruction: systemInstruction,
    outputSchema: responseSchema,
    generateContentConfig: {
      temperature: 0.1,
      maxOutputTokens: 2048,
      responseMimeType: "application/json",
    },
  });

  const runner = new InMemoryRunner({
    appName: "addresspilot-ai",
    agent,
  });

  /**
   * Streaming runs may emit multiple `isFinalResponse` events; later ones can be
   * empty and would overwrite good text if we only kept the last. Prefer the
   * longest non-empty final chunk; fall back to any non-user model chunk.
   */
  let bestFinal = "";
  let bestAny = "";
  let lastApiError: string | undefined;
  for await (const event of runner.runEphemeral({
    userId: "verify-address-user",
    newMessage: {
      role: "user",
      parts: [{ text: prompt }],
    },
  })) {
    if (event.author === "user") continue;
    const apiErr = formatLlmApiError(event);
    if (apiErr) lastApiError = apiErr;

    const t = stringifyContent(event).trim();
    if (!t) continue;
    if (t.length > bestAny.length) bestAny = t;
    if (isFinalResponse(event) && t.length > bestFinal.length) bestFinal = t;
  }

  const finalText = bestFinal || bestAny;
  if (!finalText) {
    if (useVertex) {
      const detail = lastApiError ? ` API detail: ${lastApiError}.` : "";
      throw new Error(
        `Empty model response from Vertex AI.${detail} Usual fixes: run \`gcloud auth application-default login\` or set GOOGLE_APPLICATION_CREDENTIALS to a service account with Vertex AI User; enable Vertex AI API; set GOOGLE_CLOUD_PROJECT and GOOGLE_CLOUD_LOCATION to a region where ${modelName} is available (try GOOGLE_AI_MODEL=gemini-2.0-flash if the model id is wrong for Vertex).`,
      );
    }
    const detail = lastApiError ? ` (${lastApiError})` : "";
    throw new Error(`Empty model response.${detail}`);
  }
  return finalText;
}

