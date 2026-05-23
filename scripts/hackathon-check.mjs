import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function readEnvLocal() {
  const p = path.join(root, ".env.local");
  if (!fs.existsSync(p)) return {};
  const data = fs.readFileSync(p, "utf8");
  const out = {};
  for (const line of data.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith("#") || !s.includes("=")) continue;
    const i = s.indexOf("=");
    const k = s.slice(0, i).trim();
    const v = s.slice(i + 1).trim();
    out[k] = v;
  }
  return out;
}

function exists(rel) {
  return fs.existsSync(path.join(root, rel));
}

function check(name, ok, fix) {
  return { name, ok, fix };
}

const env = readEnvLocal();
const checks = [
  check("`LICENSE` exists", exists("LICENSE"), "Add an OSI-approved license at repo root."),
  check("`README.md` exists", exists("README.md"), "Document setup + demo flow + MCP usage."),
  check("MongoDB MCP configured", Boolean(env.MONGODB_MCP_COMMAND && env.MONGODB_MCP_TOOL), "Set MONGODB_MCP_COMMAND / MONGODB_MCP_TOOL in `.env.local`."),
  check("Audit DB settings configured", Boolean(env.MONGODB_AUDIT_DATABASE && env.MONGODB_AUDIT_COLLECTION), "Set MONGODB_AUDIT_DATABASE / MONGODB_AUDIT_COLLECTION."),
  check("ADK using Vertex mode", env.GOOGLE_GENAI_USE_VERTEXAI === "true", "Set GOOGLE_GENAI_USE_VERTEXAI=true."),
  check("Vertex project configured", Boolean(env.GOOGLE_CLOUD_PROJECT), "Set GOOGLE_CLOUD_PROJECT."),
  check("Vertex location configured", Boolean(env.GOOGLE_CLOUD_LOCATION), "Set GOOGLE_CLOUD_LOCATION (e.g. us-central1)."),
  check("Strict compliance mode enabled", env.HACKATHON_STRICT_MODE === "true", "Set HACKATHON_STRICT_MODE=true."),
];

const failed = checks.filter((c) => !c.ok);
for (const c of checks) {
  const prefix = c.ok ? "PASS" : "FAIL";
  console.log(`${prefix} ${c.name}`);
  if (!c.ok) console.log(`  -> ${c.fix}`);
}

if (failed.length > 0) {
  console.error(`\n${failed.length} checks failed.`);
  process.exit(1);
}

console.log("\nAll hackathon readiness checks passed.");

const probe = process.argv.includes("--probe") || env.HACKATHON_PROBE === "true";
if (probe) {
  const base = process.env.HACKATHON_PROBE_URL?.trim() || "http://localhost:3000";
  const url = `${base.replace(/\/$/, "")}/api/verify-address`;
  console.log(`\nProbe: POST ${url} (set HACKATHON_PROBE_URL to override base)`);
  try {
    const probeHeaders = { "Content-Type": "application/json" };
    if (env.ADDRESSPILOT_API_SECRET?.trim()) {
      probeHeaders["x-addresspilot-api-secret"] = env.ADDRESSPILOT_API_SECRET.trim();
    }
    const res = await fetch(url, {
      method: "POST",
      headers: probeHeaders,
      body: JSON.stringify({
        address: "58 WATERTON AVE\nMATRAVILLE NSW 2036",
      }),
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    const okish = [200, 429, 502, 503].includes(res.status);
    if (!okish) {
      console.error(`FAIL Probe unexpected status ${res.status}`);
      process.exit(1);
    }
    console.log(
      `PASS Probe status ${res.status}` +
        (json?.meta ? ` meta.engine=${json.meta.engine} meta.authMode=${json.meta.authMode}` : ""),
    );
  } catch (e) {
    console.error("FAIL Probe request failed — is the dev server running? Try: npm run dev");
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
