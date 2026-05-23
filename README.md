# AddressPilot AI

**Live demo:** https://addresspilot-ai-767656572248.us-central1.run.app

AddressPilot AI is a hackathon-ready shipping-address agent built with Next.js and Gemini.
It verifies Australian addresses, withholds speculative corrections when locality confidence is low,
and runs a human-approved partner action via MCP for the MongoDB track.

## For judges (async review, ~2 minutes)

Judges care most about **provable ADK + Vertex**, **human-approved MCP → MongoDB**, and **safety withholding**.

1. Open the **hosted demo:** https://addresspilot-ai-767656572248.us-central1.run.app
2. Run **Verify** → confirm the **Verification engine (API meta)** block shows **`engine: adk`** and **`authMode: vertex`**.
3. **Approve** the mission → **`POST /api/agent-action`** should succeed (`result.ok: true`).
4. **MongoDB Atlas** → collection **`verification_audit`** (default DB **`addresspilot`**) should contain a document with **`mission`**, **`partner`**, **`runId`**.
5. **Safety** → use an **unverified suburb** scenario → no ship-ready corrected label; partner write **blocked**.

**Evidence and rubric:** [`docs/JUDGE_REVIEW.md`](docs/JUDGE_REVIEW.md) · **Full checklist + deploy for judges:** [`docs/HACKATHON_SUBMISSION.md`](docs/HACKATHON_SUBMISSION.md) (see section **6**)

## Hackathon positioning

- **Partner track:** MongoDB
- **Mission:** Address Risk Resolution
- **Agent flow:** Plan -> Verify -> Policy Gate -> Human Approval -> MCP Action
- **Safety rule:** If suburb/locality is unverified, no corrected address/suggestion/label is shown.

## Tech stack

- Next.js 16 (App Router)
- React 19 + Tailwind + Framer Motion
- Google ADK (`@google/adk`) + Gemini models
- MCP client transport (`@modelcontextprotocol/sdk`)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy env template and fill values:
   ```bash
   cp .env.example .env.local
   ```
3. Start dev server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.

## Environment variables

See `.env.example` for full values. Main groups:

**Gemini / Vertex (ADK)**

- `GEMINI_API_KEY` — only if **not** using Vertex (`GOOGLE_GENAI_USE_VERTEXAI` unset or `false`). With **hackathon strict mode**, verification requires Vertex only; this key is optional.
- `GOOGLE_AI_MODEL` / `GEMINI_MODEL` (optional model id; default `gemini-2.0-flash`)
- `GOOGLE_GENAI_USE_VERTEXAI=true` with `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION` (e.g. `us-central1`) for Vertex.
- **Service account:** set `GOOGLE_APPLICATION_CREDENTIALS` to a JSON path, **or** place a service-account JSON at the repo root: the server sets `GOOGLE_APPLICATION_CREDENTIALS` automatically when that file exists (`VERTEX_SERVICE_ACCOUNT_FILENAME`, default `addresspilot-hackathon-e5120a290b40.json`). Never commit keys; `.gitignore` lists `addresspilot-hackathon-*.json`.
- `HACKATHON_STRICT_MODE=true` — `/api/verify-address` rejects non-Vertex auth (submission checklist).

**Public API hardening (optional)**

- `ADDRESSPILOT_API_SECRET` — if set, clients must send `x-addresspilot-api-secret` or `Authorization: Bearer …`. For browser demos only, duplicate as `NEXT_PUBLIC_ADDRESSPILOT_API_SECRET` (same string); this is **not** production-safe.
- `ADDRESSPILOT_RATE_LIMIT_VERIFY_PER_MINUTE` (default `60`, `0` = disable)
- `ADDRESSPILOT_RATE_LIMIT_AGENT_PER_MINUTE` (default `30`, `0` = disable)

**MongoDB MCP**

- `MDB_MCP_CONNECTION_STRING` (Atlas URI; include database name — see [MongoDB MCP get started](https://www.mongodb.com/docs/mcp-server/get-started/))
- `MDB_MCP_READ_ONLY=false` when using `insert-many` for audit writes
- `MONGODB_MCP_COMMAND` (e.g. `npx`), `MONGODB_MCP_ARGS` (e.g. `-y mongodb-mcp-server@latest`), `MONGODB_MCP_TOOL=insert-many`
- `MONGODB_AUDIT_DATABASE` / `MONGODB_AUDIT_COLLECTION` (defaults: `addresspilot` / `verification_audit`)

**Cursor MongoDB plugin:** that flow configures **Cursor chat**. **AddressPilot** still needs the `MDB_MCP_*` and `MONGODB_MCP_*` values in `.env.local` for `POST /api/agent-action`.

## API routes

- `POST /api/verify-address` — AU address verification via ADK `LlmAgent`; response includes `meta.engine` / `meta.authMode` for demos.
- `POST /api/agent-action` — human-approved MongoDB MCP write (audit document).

## Safety policy behavior

For unverified suburbs/localities (e.g. `Johnburgh`), the app:

- Shows original input and risk notes only
- Hides corrected-address output
- Hides highlight diffs and printable label
- Blocks partner write actions

## Commands

- `npm run dev` — local app (Webpack dev server — avoids Turbopack cache corruption on some Windows setups; use `npm run dev:turbo` for Turbopack)
- `npm run clean` — delete `.next` if dev/build cache is corrupted (stop dev first)
- `npm run lint` — ESLint
- `npm run test` — unit tests (`parseModelJson`)
- `npm run build` — production build
- `npm run smoke` — HTTP smoke checks (`SMOKE_BASE_URL` optional)
- `npm run hackathon:check` — env/file checklist; add ` --probe` while `npm run dev` is running to POST `/api/verify-address` once (uses `HACKATHON_PROBE_URL` if set; sends `ADDRESSPILOT_API_SECRET` from `.env.local` when configured)

## Submission checklist

- **Hosted demo URL** — also paste at the top of [`docs/JUDGE_REVIEW.md`](docs/JUDGE_REVIEW.md) or in README “For judges” so reviewers don’t hunt Devpost comments.
- Public source repository
- `LICENSE` present at repo root
- 3-minute demo video covering:
  - problem and impact
  - agent workflow and oversight
  - MCP action execution
  - safety behavior for unverified suburbs
