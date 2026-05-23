# Rapid Agent Hackathon Submission Checklist

Track: **MongoDB**

**Judges:** for a short evidence pass (rubric + file map), read [`JUDGE_REVIEW.md`](./JUDGE_REVIEW.md) first.

## 1) Runtime/tech compliance

- [ ] `GOOGLE_GENAI_USE_VERTEXAI=true`
- [ ] `GOOGLE_CLOUD_PROJECT` configured
- [ ] `GOOGLE_CLOUD_LOCATION` configured (for example `us-central1`)
- [ ] `HACKATHON_STRICT_MODE=true` (forces `/api/verify-address` to reject non-Vertex mode)
- [ ] `npm run hackathon:check` passes
- [ ] (Optional) With `npm run dev` running: `npm run hackathon:check -- --probe` hits `/api/verify-address` and reports status (set `HACKATHON_PROBE_URL` if needed)

## 2) Partner MCP compliance

- [ ] `MONGODB_MCP_COMMAND`, `MONGODB_MCP_TOOL` configured
- [ ] `MDB_MCP_CONNECTION_STRING` valid
- [ ] `POST /api/agent-action` returns `ok: true`
- [ ] audit document appears in `addresspilot.verification_audit`

## 3) Submission assets

- [ ] Hosted project URL (publicly accessible)
- [ ] Public repository URL
- [ ] Open source `LICENSE` in repo root
- [ ] Demo video URL (<= 3 minutes, English or English subtitles)
- [ ] Devpost form completed (track set to MongoDB)

## 4) Demo flow (record this)

1. Enter an address and run verification (`/api/verify-address`)
2. Show ADK metadata in API response (`meta.engine=adk`, `meta.authMode=vertex`)
3. Approve mission action
4. Execute MCP write (`/api/agent-action`)
5. Show inserted document in MongoDB Atlas

## 5) Safety checks before publishing

- [ ] no secrets in git history / files
- [ ] `.env.local` is ignored
- [ ] rotate any exposed API keys before final submit

## 6) Putting a build online for judge testing

**Recommended: Google Cloud Run** — step-by-step (中文): [`docs/CLOUD_RUN_DEPLOY.md`](./CLOUD_RUN_DEPLOY.md)

Judges need a **public HTTPS URL**. Pick a host, set the **same logical env** as `.env.local`, then smoke-test **verify → approve → Atlas**.

### Option A — **Google Cloud Run** (strong fit if you already use Vertex)

See **[`CLOUD_RUN_DEPLOY.md`](./CLOUD_RUN_DEPLOY.md)** — **3 steps:** copy `.env.cloudrun.example` → `npm run deploy:cloudrun`.

### Option B — **Vercel** (fast for Next.js)

1. Import the GitHub repo, set **Production** environment variables to match `.env.example` (never commit secrets).
2. For **Vertex ADC** on Vercel you usually must supply credentials explicitly (no repo-root JSON). Typical approaches: **minified service-account JSON** in a single env var consumed by your stack, or a **base64** secret decoded at runtime — test that `/api/verify-address` returns `meta.authMode: "vertex"` after deploy.
3. `/api/agent-action` runs **`npx`** / MCP as a child process: confirm it completes within your plan’s **function timeout**; add `maxDuration` on those routes if your platform supports it (otherwise use Option A or C).

### Option C — **Railway, Render, Fly.io** (full Node container)

1. Set **Start command** to `npm run start` and **Build** to `npm run build`.
2. Inject env vars from the host’s secret UI. Often easier than pure serverless for **longer** verify/MCP calls.

### Env vars judges indirectly depend on

Mirror `.env.example`: Vertex flags + project/location, strict mode, Mongo URI (`MDB_MCP_CONNECTION_STRING`), `MDB_MCP_READ_ONLY=false` for writes, `MONGODB_MCP_COMMAND` / `MONGODB_MCP_ARGS` / `MONGODB_MCP_TOOL`, audit DB/collection names. If you enabled **`ADDRESSPILOT_API_SECRET`**, set **`NEXT_PUBLIC_ADDRESSPILOT_API_SECRET`** too or judges’ browsers cannot call your API.

### Before you paste the link anywhere

From a **clean browser** (or incognito): verify → see **adk / vertex** meta → approve → see **Atlas** document. Update **[`JUDGE_REVIEW.md`](./JUDGE_REVIEW.md)** with the final URL.