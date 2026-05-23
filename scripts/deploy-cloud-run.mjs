#!/usr/bin/env node
/**
 * One-command Cloud Run deploy: reads .env.cloudrun, runs gcloud run deploy --source .
 * Usage: npm run deploy:cloudrun
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(root, "..");
const envPath = path.join(repoRoot, ".env.cloudrun");

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith("#") || !s.includes("=")) continue;
    const i = s.indexOf("=");
    out[s.slice(0, i).trim()] = s.slice(i + 1).trim();
  }
  return out;
}

function resolveGcloudBin() {
  if (process.env.GCLOUD_BIN?.trim()) return process.env.GCLOUD_BIN.trim();
  if (process.platform !== "win32") return "gcloud";
  const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const pf = process.env.ProgramFiles || "C:\\Program Files";
  const candidates = [
    process.env.CLOUDSDK_ROOT
      ? path.join(process.env.CLOUDSDK_ROOT, "bin", "gcloud.cmd")
      : "",
    path.join(pf86, "Google", "Cloud SDK", "google-cloud-sdk", "bin", "gcloud.cmd"),
    path.join(pf, "Google", "Cloud SDK", "google-cloud-sdk", "bin", "gcloud.cmd"),
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      // ignore
    }
  }
  return "gcloud";
}

const GCLOUD = resolveGcloudBin();

function quoteWinArg(s) {
  const str = String(s);
  if (/[\s"&|<>^]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

/** Windows: gcloud.cmd paths contain spaces — one shell command line with outer quotes. */
function spawnGcloud(args, { capture = false } = {}) {
  if (process.platform === "win32") {
    const cmdLine = `"${GCLOUD}" ${args.map(quoteWinArg).join(" ")}`;
    return spawnSync(cmdLine, {
      shell: true,
      stdio: capture ? "pipe" : "inherit",
      encoding: capture ? "utf8" : undefined,
    });
  }
  return spawnSync(GCLOUD, args, {
    stdio: capture ? "pipe" : "inherit",
    encoding: capture ? "utf8" : undefined,
  });
}

function gcloud(args) {
  const r = spawnGcloud(args);
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const fileEnv = readEnvFile(envPath);
if (!fs.existsSync(envPath)) {
  console.error("Missing .env.cloudrun — copy .env.cloudrun.example and fill in values:");
  console.error("  cp .env.cloudrun.example .env.cloudrun");
  process.exit(1);
}

const project = fileEnv.GOOGLE_CLOUD_PROJECT?.trim();
const region = fileEnv.GOOGLE_CLOUD_LOCATION?.trim() || "us-central1";
if (!project) {
  console.error(".env.cloudrun must set GOOGLE_CLOUD_PROJECT");
  process.exit(1);
}
if (!fileEnv.MDB_MCP_CONNECTION_STRING?.trim()) {
  console.error(".env.cloudrun must set MDB_MCP_CONNECTION_STRING");
  process.exit(1);
}

const deployEnv = {
  ...fileEnv,
  GOOGLE_GENAI_USE_VERTEXAI: "true",
  GOOGLE_CLOUD_PROJECT: project,
  GOOGLE_CLOUD_LOCATION: region,
  HACKATHON_STRICT_MODE: "true",
  MDB_MCP_READ_ONLY: "false",
  MONGODB_MCP_COMMAND: "/app/scripts/run-mongodb-mcp.sh",
  MONGODB_MCP_CWD: "/app/mcp-bundle/node_modules/mongodb-mcp-server",
  MONGODB_MCP_TOOL: fileEnv.MONGODB_MCP_TOOL?.trim() || "insert-many",
  MONGODB_AUDIT_DATABASE: fileEnv.MONGODB_AUDIT_DATABASE?.trim() || "addresspilot",
  MONGODB_AUDIT_COLLECTION: fileEnv.MONGODB_AUDIT_COLLECTION?.trim() || "verification_audit",
};

const mongoUri = deployEnv.MDB_MCP_CONNECTION_STRING?.trim();
if (!mongoUri) {
  console.error(".env.cloudrun must set MDB_MCP_CONNECTION_STRING");
  process.exit(1);
}

// Keep Mongo URI out of YAML (passwords with # or " break Cloud Run env-vars-file).
const { MDB_MCP_CONNECTION_STRING: _drop, ...deployEnvForYaml } = deployEnv;

const envYamlPath = path.join(repoRoot, ".env.cloudrun.deploy.yaml");
const yamlLines = Object.entries(deployEnvForYaml)
  .filter(([, v]) => v !== undefined && String(v).trim() !== "")
  .map(([k, v]) => `${k}: "${String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
fs.writeFileSync(envYamlPath, yamlLines.join("\n") + "\n", "utf8");

console.log(`\n→ Project: ${project}  Region: ${region}`);
console.log(`→ gcloud: ${GCLOUD}\n`);

gcloud(["config", "set", "project", project]);
gcloud([
  "services",
  "enable",
  "run.googleapis.com",
  "cloudbuild.googleapis.com",
  "artifactregistry.googleapis.com",
  "aiplatform.googleapis.com",
  "secretmanager.googleapis.com",
]);

const desc = spawnGcloud(["projects", "describe", project, "--format=value(projectNumber)"], {
  capture: true,
});
const projectNumber = desc.stdout?.trim();

const secretName = "mdb-mcp-uri";
const secretFile = path.join(repoRoot, ".env.cloudrun.mongo.secret");
fs.writeFileSync(secretFile, mongoUri, "utf8");
console.log(`\n→ Sync MongoDB URI to Secret Manager (${secretName})…\n`);
const secretExists =
  spawnGcloud(["secrets", "describe", secretName, "--quiet"], { capture: true }).status === 0;
if (secretExists) {
  gcloud(["secrets", "versions", "add", secretName, `--data-file=${secretFile}`]);
} else {
  gcloud(["secrets", "create", secretName, `--data-file=${secretFile}`, "--quiet"]);
}
try {
  fs.unlinkSync(secretFile);
} catch {
  // ignore
}

if (projectNumber) {
  const sa = `${projectNumber}-compute@developer.gserviceaccount.com`;
  console.log(`\n→ Grant Vertex AI User to ${sa}\n`);
  gcloud([
    "projects",
    "add-iam-policy-binding",
    project,
    `--member=serviceAccount:${sa}`,
    "--role=roles/aiplatform.user",
    "--quiet",
  ]);
  gcloud([
    "secrets",
    "add-iam-policy-binding",
    secretName,
    `--member=serviceAccount:${sa}`,
    "--role=roles/secretmanager.secretAccessor",
    "--quiet",
  ]);
}

console.log("\n→ Building and deploying (first time ~10–15 min)…\n");

gcloud([
  "run",
  "deploy",
  "addresspilot-ai",
  "--source",
  repoRoot,
  "--region",
  region,
  "--platform",
  "managed",
  "--allow-unauthenticated",
  "--port",
  "8080",
  "--memory",
  "1Gi",
  "--cpu",
  "1",
  "--timeout",
  "300",
  "--min-instances",
  "0",
  "--max-instances",
  "3",
  `--env-vars-file=${envYamlPath}`,
  `--set-secrets=MDB_MCP_CONNECTION_STRING=${secretName}:latest`,
  "--quiet",
]);

try {
  fs.unlinkSync(envYamlPath);
} catch {
  // ignore
}

console.log("\n✓ Done. Copy the Service URL above into docs/JUDGE_REVIEW.md and Devpost.\n");
