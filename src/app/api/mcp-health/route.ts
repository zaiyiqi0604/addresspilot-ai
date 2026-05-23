import { NextResponse } from "next/server";
import fs from "node:fs";
import {
  readMcpConfigFromEnv,
  resolveMongoConnectionStringForMcp,
} from "@/lib/mcpClient";

export const runtime = "nodejs";

function commandExists(path: string): boolean {
  try {
    return fs.existsSync(path);
  } catch {
    return false;
  }
}

/** Safe diagnostics for Cloud Run / Railway MCP setup (no secrets returned). */
export async function GET() {
  const mcp = readMcpConfigFromEnv();
  const uri = resolveMongoConnectionStringForMcp();
  const cmd = mcp?.command ?? process.env.MONGODB_MCP_COMMAND?.trim() ?? "";

  return NextResponse.json({
    ok: Boolean(mcp && uri),
    mcpConfigured: Boolean(mcp),
    mongoUriConfigured: Boolean(uri),
    mongoUriLength: uri?.length ?? 0,
    mcpCommand: cmd,
    mcpCommandExists: cmd ? commandExists(cmd) : false,
    mcpTool: mcp?.toolName ?? null,
    mdbMcpReadOnly: process.env.MDB_MCP_READ_ONLY ?? "(unset)",
    hint: !uri
      ? "Set MDB_MCP_CONNECTION_STRING on the host (Cloud Run Variables or Secret)."
      : !mcp
        ? "Set MONGODB_MCP_COMMAND and MONGODB_MCP_TOOL."
        : cmd && !commandExists(cmd)
          ? "MCP command path missing in container — redeploy with latest Dockerfile."
          : "If approve still fails, allow 0.0.0.0/0 in Atlas Network Access.",
  });
}
