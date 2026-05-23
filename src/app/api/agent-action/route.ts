import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { assertAgentRateLimit, assertApiSecret } from "@/lib/apiRouteGuards";
import { HACKATHON_TRACK } from "@/lib/hackathonConfig";
import { callMcpTool, readMcpConfigFromEnv } from "@/lib/mcpClient";

export const runtime = "nodejs";

type ActionRequestBody = {
  original?: unknown;
  riskLevel?: unknown;
  confidence?: unknown;
  withholdCorrection?: unknown;
  notes?: unknown;
};

export async function POST(req: Request) {
  const secretDenied = assertApiSecret(req);
  if (secretDenied) return secretDenied;
  const rateDenied = assertAgentRateLimit(req);
  if (rateDenied) return rateDenied;

  let body: ActionRequestBody;
  try {
    body = (await req.json()) as ActionRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const original = typeof body.original === "string" ? body.original.trim() : "";
  if (!original) {
    return NextResponse.json({ error: "Field \"original\" is required." }, { status: 400 });
  }

  const runId = randomUUID();
  const inputHash = createHash("sha256").update(original).digest("hex");
  const payload = {
    runId,
    mission: HACKATHON_TRACK.missionName,
    partner: HACKATHON_TRACK.partner,
    action: HACKATHON_TRACK.mcpActionName,
    inputHash,
    riskLevel: typeof body.riskLevel === "string" ? body.riskLevel : "ATTENTION",
    confidence:
      typeof body.confidence === "number" && Number.isFinite(body.confidence)
        ? Math.round(body.confidence)
        : 0,
    withholdCorrection: body.withholdCorrection === true,
    notes: Array.isArray(body.notes)
      ? body.notes.map((x) => String(x)).slice(0, 8)
      : [],
    timestamp: new Date().toISOString(),
  };

  const mcpConfig = readMcpConfigFromEnv();
  if (!mcpConfig) {
    return NextResponse.json(
      {
        result: {
          ok: false,
          runId,
          message:
            "MCP server is not configured. Set MONGODB_MCP_COMMAND and MONGODB_MCP_TOOL to enable partner action.",
          partner: HACKATHON_TRACK.partner,
        },
      },
      { status: 503 },
    );
  }

  const toolArguments =
    mcpConfig.toolName === "insert-many"
      ? {
          database: process.env.MONGODB_AUDIT_DATABASE?.trim() || "addresspilot",
          collection: process.env.MONGODB_AUDIT_COLLECTION?.trim() || "verification_audit",
          documents: [payload],
        }
      : payload;

  const mcpResult = await callMcpTool(mcpConfig, toolArguments);
  if (!mcpResult.ok) {
    return NextResponse.json(
      {
        result: {
          ok: false,
          runId,
          message: mcpResult.message,
          partner: HACKATHON_TRACK.partner,
          outputText: mcpResult.outputText,
        },
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    result: {
      ok: true,
      runId,
      message: mcpResult.message,
      partner: HACKATHON_TRACK.partner,
      outputText: mcpResult.outputText,
    },
  });
}
