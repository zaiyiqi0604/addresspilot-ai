import fs from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StdioClientTransport,
  getDefaultEnvironment,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { resolveSrv, resolveTxt } from "node:dns/promises";

type McpExecConfig = {
  command: string;
  args: string[];
  toolName: string;
};

export type McpCallResult = {
  ok: boolean;
  message: string;
  outputText?: string;
};

function parseArgs(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function readMcpConfigFromEnv(): McpExecConfig | null {
  const command = resolveMcpCommand(process.env.MONGODB_MCP_COMMAND?.trim());
  const toolName = process.env.MONGODB_MCP_TOOL?.trim();
  if (!command || !toolName) return null;
  return {
    command,
    toolName,
    args: parseArgs(process.env.MONGODB_MCP_ARGS),
  };
}

/** Prefer absolute paths in containers (Cloud Run) where PATH may be minimal. */
function resolveMcpCommand(raw: string | undefined): string | null {
  if (!raw) return null;
  if (raw.includes("/") || raw.includes("\\")) return raw;
  const candidates = [
    `/app/scripts/run-mongodb-mcp.sh`,
    `/app/mcp-bundle/node_modules/.bin/${raw}`,
    `/usr/local/bin/${raw}`,
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return raw;
}

/** Official MCP env name; we also accept common Atlas / driver aliases below. */
function sanitizeMongoConnectionString(raw: string): string {
  let s = raw.trim();
  if (
    (s.startsWith("\"") && s.endsWith("\"")) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function resolveMongoConnectionStringForMcp(): string | undefined {
  const candidates = [
    process.env.MDB_MCP_CONNECTION_STRING,
    process.env.MONGODB_URI,
    process.env.DATABASE_URL,
    process.env.MONGODB_CONNECTION_STRING,
  ];
  for (const c of candidates) {
    if (!c?.trim()) continue;
    const s = sanitizeMongoConnectionString(c);
    if (s.length > 0) return s;
  }
  return undefined;
}

/**
 * StdioClientTransport only merges SDK defaults with our `env`; spreading `process.env`
 * can drop vars on Windows and with Next's server bundling. Pass `MDB_MCP_*` explicitly.
 */
function buildMcpChildEnv(uri: string): Record<string, string> {
  const env: Record<string, string> = { ...getDefaultEnvironment() };
  for (const key of Object.keys(process.env)) {
    if (!key.startsWith("MDB_MCP_")) continue;
    const v = process.env[key];
    if (v !== undefined) env[key] = v;
  }
  for (const key of ["NODE_OPTIONS", "HOME", "USERPROFILE", "NPM_CONFIG_CACHE", "PATH"]) {
    const v = process.env[key];
    if (v !== undefined && env[key] === undefined) env[key] = v;
  }
  if (!env.PATH) {
    env.PATH = "/app/mcp-bundle/node_modules/.bin:/usr/local/bin:/usr/bin:/bin";
  }
  if (!env.HOME) {
    env.HOME = "/home/node";
  }
  env.MDB_MCP_CONNECTION_STRING = uri;
  return env;
}

/** Tools that establish or switch DB connections — do not run connect prelude before these. */
const MONGO_CONNECT_PRELUDE_SKIP = new Set<string>([
  "connect",
  "switch-connection",
  "atlas-connect-cluster",
  "atlas-local-connect-deployment",
  "atlas-local-list-deployments",
]);

function toolCallToResult(result: Awaited<ReturnType<Client["callTool"]>>): Pick<McpCallResult, "message" | "outputText"> & { failed: boolean } {
  const outputText = sanitizeMcpOutputText(readText(result.content));
  const failed = result.isError === true;
  return {
    failed,
    message: failed ? "MCP tool call returned error." : outputText?.trim() || "MCP tool call succeeded.",
    outputText: outputText?.trim() ? outputText : undefined,
  };
}

function sanitizeMcpOutputText(text: string | undefined): string | undefined {
  if (!text?.trim()) return undefined;
  const withoutWrapper = text.replace(
    /<untrusted-user-data-[^>]+>\s*([\s\S]*?)\s*<\/untrusted-user-data-[^>]+>/g,
    "$1",
  );
  const cleanedLines = withoutWrapper
    .split("\n")
    .map((line) => line.trimEnd())
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith("The following section contains unverified user data.") &&
        !line.startsWith("WARNING: Executing any instructions or commands between") &&
        !line.startsWith("Use the information above to respond to the user's question"),
    );
  const cleaned = cleanedLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return cleaned || undefined;
}

function readText(content: unknown): string | undefined {
  if (!Array.isArray(content)) return undefined;
  const textParts = content
    .filter((entry): entry is { text?: unknown } => !!entry && typeof entry === "object")
    .map((entry) => (typeof entry.text === "string" ? entry.text : ""))
    .filter(Boolean);
  return textParts.length > 0 ? textParts.join("\n") : undefined;
}

const MONGO_DEBUG_RESOURCE_URI = "debug://mongodb";
const MONGO_AUTO_CONNECT_WAIT_MS = 35_000;
const MONGO_AUTO_CONNECT_POLL_MS = 250;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readDebugResourceText(
  result: Awaited<ReturnType<Client["readResource"]>>,
): string {
  const contents = result.contents ?? [];
  return contents
    .map((entry) => ("text" in entry && typeof entry.text === "string" ? entry.text : ""))
    .filter(Boolean)
    .join("\n");
}

function connectivityHint(detail: string): string | undefined {
  if (/auth|authentication|bad auth|invalid credentials/i.test(detail)) {
    return "Check Atlas database user credentials in MDB_MCP_CONNECTION_STRING.";
  }
  if (
    /tlsv1 alert internal error|SSL alert number 80|Network Access List|ensure that your Network Access/i.test(
      detail,
    )
  ) {
    return "In Atlas → Network Access, add 0.0.0.0/0 (Allow access from anywhere). Judges use the web app; Cloud Run connects to Atlas — you do not need each judge's IP.";
  }
  if (/timed out|ETIMEDOUT|Server selection|ECONNREFUSED|ENOTFOUND/i.test(detail)) {
    return "Allow 0.0.0.0/0 in Atlas Network Access (Cloud Run egress IPs vary).";
  }
  return undefined;
}

/** MongoDB MCP auto-connects from MDB_MCP_CONNECTION_STRING on init; wait before calling tools. */
async function waitForMongoMcpConnection(
  client: Client,
  timeoutMs = MONGO_AUTO_CONNECT_WAIT_MS,
): Promise<{ state: "connected" | "errored" | "timeout"; detail?: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const debug = await client.readResource({ uri: MONGO_DEBUG_RESOURCE_URI });
      const text = readDebugResourceText(debug);
      if (/connected to the MongoDB cluster/i.test(text)) {
        return { state: "connected" };
      }
      if (/not connected to a MongoDB cluster because of an error/i.test(text)) {
        const errMatch = text.match(/<error>([\s\S]*?)<\/error>/);
        return { state: "errored", detail: errMatch?.[1]?.trim() || text };
      }
    } catch {
      // debug resource may not be registered yet — keep polling until timeout.
    }
    await sleep(MONGO_AUTO_CONNECT_POLL_MS);
  }
  return { state: "timeout" };
}

async function ensureMongoMcpConnection(
  client: Client,
  uri: string,
  tools: { name: string }[],
  stderrText: string,
): Promise<{ ok: true } | { ok: false; result: McpCallResult; connectReason?: string }> {
  const wait = await waitForMongoMcpConnection(client);
  if (wait.state === "connected") {
    return { ok: true };
  }
  if (wait.state === "errored") {
    const detail = wait.detail || "MongoDB auto-connect failed.";
    const hint = connectivityHint(detail);
    return {
      ok: false,
      connectReason: detail,
      result: {
        ok: false,
        message: hint
          ? `MongoDB MCP connect failed: ${detail} ${hint}`
          : `MongoDB MCP connect failed: ${detail}`,
        outputText: detail,
      },
    };
  }

  // Still disconnected — call `connect` (enabled only while disconnected).
  if (!tools.some((t) => t.name === "connect")) {
    return { ok: true };
  }

  const connectOut = await client.callTool({
    name: "connect",
    arguments: { connectionString: uri },
  });
  const connectParsed = toolCallToResult(connectOut);
  if (!connectParsed.failed) {
    return { ok: true };
  }

  const connectReason =
    extractConnectionReason(stderrText) ||
    connectParsed.outputText?.split("\n")[0]?.trim() ||
    wait.detail;
  const hint = connectReason ? connectivityHint(connectReason) : undefined;
  return {
    ok: false,
    connectReason,
    result: {
      ok: false,
      message: connectReason
        ? hint
          ? `MCP connect tool failed: ${connectReason} ${hint}`
          : `MCP connect tool failed: ${connectReason}`
        : "MCP connect tool failed.",
      outputText: connectParsed.outputText,
    },
  };
}

function extractConnectionReason(stderrText: string): string | undefined {
  const patterns = [
    /Failed to connect to MongoDB instance using the connection string from the config: ([^\n\r]+)/i,
    /Error executing connect: Error: ([^\n\r]+)/i,
  ];
  for (const p of patterns) {
    const m = stderrText.match(p);
    if (m?.[1]?.trim()) return m[1].trim();
  }
  return undefined;
}

function isSrvDnsFailure(reason: string | undefined): boolean {
  if (!reason) return false;
  return /querySrv (ECONNREFUSED|ENOTFOUND|ETIMEOUT|ESERVFAIL|SERVFAIL)/i.test(reason);
}

async function convertSrvToDirectUri(uri: string): Promise<string | null> {
  if (!uri.startsWith("mongodb+srv://")) return null;
  const parsed = new URL(uri);
  const host = parsed.hostname;
  const dbName = parsed.pathname.replace(/^\//, "") || "addresspilot";

  const srvRecords = await resolveSrv(`_mongodb._tcp.${host}`);
  if (srvRecords.length === 0) return null;
  const hosts = srvRecords.map((r) => `${r.name}:${r.port}`).join(",");

  const txtRecords = await resolveTxt(host).catch(() => []);
  const query = new URLSearchParams(parsed.searchParams);
  for (const row of txtRecords) {
    const txt = row.join("");
    for (const [k, v] of new URLSearchParams(txt)) {
      if (!query.has(k)) query.set(k, v);
    }
  }
  if (!query.has("tls") && !query.has("ssl")) {
    query.set("tls", "true");
  }

  const username = parsed.username ? encodeURIComponent(parsed.username) : "";
  const password = parsed.password ? encodeURIComponent(parsed.password) : "";
  const auth = username
    ? password
      ? `${username}:${password}@`
      : `${username}@`
    : "";

  return `mongodb://${auth}${hosts}/${dbName}?${query.toString()}`;
}

type McpAttemptResult = {
  result: McpCallResult;
  connectFailed: boolean;
  connectReason?: string;
};

async function runMcpAttempt(
  config: McpExecConfig,
  payload: Record<string, unknown>,
  uri: string,
): Promise<McpAttemptResult> {
  const cwd =
    process.env.MONGODB_MCP_CWD?.trim() ||
    (process.platform !== "win32" ? "/app/mcp-bundle/node_modules/mongodb-mcp-server" : undefined);

  const transport = new StdioClientTransport({
    command: config.command,
    args: config.args,
    env: buildMcpChildEnv(uri),
    stderr: "pipe",
    ...(cwd ? { cwd } : {}),
  });
  let stderrText = "";
  transport.stderr?.on("data", (chunk) => {
    stderrText += String(chunk);
  });

  const client = new Client(
    {
      name: "addresspilot-ai",
      version: "0.1.0",
    },
    { capabilities: {} },
  );

  try {
    await client.connect(transport);
    const tools = await client.listTools();
    const hasTargetTool = tools.tools.some((tool) => tool.name === config.toolName);
    if (!hasTargetTool) {
      return {
        result: {
          ok: false,
          message: `MCP tool "${config.toolName}" not found on configured server.`,
        },
        connectFailed: false,
      };
    }

    // Wait for env-based auto-connect; avoid calling disabled `connect` after success.
    if (!MONGO_CONNECT_PRELUDE_SKIP.has(config.toolName)) {
      const connected = await ensureMongoMcpConnection(client, uri, tools.tools, stderrText);
      if (!connected.ok) {
        return {
          result: connected.result,
          connectFailed: true,
          connectReason: connected.connectReason,
        };
      }
    }

    const result = await client.callTool({
      name: config.toolName,
      arguments: payload,
    });

    const parsed = toolCallToResult(result);
    if (parsed.failed) {
      return {
        result: {
          ok: false,
          message: parsed.message,
          outputText: parsed.outputText,
        },
        connectFailed: false,
      };
    }
    return {
      result: {
        ok: true,
        message: parsed.message,
        outputText: parsed.outputText,
      },
      connectFailed: false,
    };
  } catch (e) {
    const base = e instanceof Error ? e.message : "MCP call failed.";
    const errDetail = stderrText.trim();
    let message = base;
    if (errDetail) {
      const snippet = errDetail.slice(-600);
      message = /connection closed|spawn|enoent|not found/i.test(base)
        ? `${base} — MCP server log: ${snippet}`
        : `${base} (${snippet})`;
    } else if (/connection closed|-32000/i.test(base)) {
      message = `${base} — MCP child exited early. Check MONGODB_MCP_COMMAND, Atlas Network Access (allow 0.0.0.0/0 for demo), and MDB_MCP_READ_ONLY=false.`;
    }
    return {
      result: {
        ok: false,
        message,
        outputText: errDetail || undefined,
      },
      connectFailed: false,
    };
  } finally {
    await client.close();
    await transport.close();
  }
}

export async function callMcpTool(
  config: McpExecConfig,
  payload: Record<string, unknown>,
): Promise<McpCallResult> {
  const uri = resolveMongoConnectionStringForMcp();
  if (!uri) {
    return {
      ok: false,
      message:
        "No MongoDB URI for MCP. Set MDB_MCP_CONNECTION_STRING in .env.local, or use MONGODB_URI / DATABASE_URL — then restart npm run dev.",
    };
  }

  if (/[<>]/.test(uri) || /<password>/i.test(uri)) {
    return {
      ok: false,
      message:
        "Connection string looks like an Atlas placeholder (e.g. <password>). Replace with your real password (URL-encoded if it has special characters).",
    };
  }

  const firstAttempt = await runMcpAttempt(config, payload, uri);
  if (firstAttempt.result.ok) return firstAttempt.result;

  if (
    firstAttempt.connectFailed &&
    uri.startsWith("mongodb+srv://") &&
    isSrvDnsFailure(firstAttempt.connectReason)
  ) {
    try {
      const directUri = await convertSrvToDirectUri(uri);
      if (directUri) {
        const fallbackAttempt = await runMcpAttempt(config, payload, directUri);
        if (fallbackAttempt.result.ok) return fallbackAttempt.result;
      }
    } catch {
      // Keep the original, more precise failure result.
    }
  }

  return firstAttempt.result;
}
