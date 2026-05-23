# Judge review guide — AddressPilot AI

**Public demo URL:** https://addresspilot-ai-767656572248.us-central1.run.app

**Partner track:** MongoDB · **Agent:** Google ADK (`LlmAgent`) on **Vertex AI** · **Partner integration:** MCP → MongoDB Atlas audit collection

This page is written for **asynchronous review**: what to check, where the proof lives in code, and what you should see in the product.

---

## 1. What matters most (rubber-stamp order)

| Priority | Requirement | How you verify |
|----------|----------------|----------------|
| **A** | **AI agent** drives verification, not a static rules engine only | Use the app or `POST /api/verify-address`; response includes **`meta.engine`** = `adk`. With Vertex, **`meta.authMode`** = `vertex`. |
| **B** | **Vertex + hackathon strict path** | Submitter should run `npm run hackathon:check` (expects `HACKATHON_STRICT_MODE=true`, Vertex env). Code: `src/app/api/verify-address/route.ts`. |
| **C** | **Human oversight** before side effects | UI requires explicit approve before `POST /api/agent-action`. Code: `src/components/AddressPilotApp.tsx` → `src/app/api/agent-action/route.ts`. |
| **D** | **MongoDB partner action** | After approve, **`POST /api/agent-action`** returns `result.ok: true` and MCP inserts into **`verification_audit`** (defaults: DB `addresspilot`, collection `verification_audit`). Code: `src/lib/mcpClient.ts`. |
| **E** | **Safety / policy** | For low-confidence or unverified locality, **no** ship-ready corrected label and **no** partner write; UI blocks approve. Try a fictitious or unverified suburb scenario. |

---

## 2. Two-minute product pass (hosted or local)

1. Open the demo (submitter: **paste your public URL** at the top of your Devpost / README).
2. **Verify** an Australian address → confirm the **“Verification engine (API meta)”** panel shows **`engine: adk`** and **`authMode: vertex`** (when Vertex is configured).
3. **Approve** the mission → confirm success (partner action completed).
4. **MongoDB Atlas** → open **`addresspilot.verification_audit`** (or submitter’s configured DB/collection) → confirm a new document with **`mission`**, **`partner`**, **`runId`**, **`inputHash`**.
5. **Safety** → run verification on an **unverified suburb** case (submitter may list an example in the demo video) → confirm **withheld** behaviour and **blocked** approve.

---

## 3. Optional API spot-check

```http
POST /api/verify-address
Content-Type: application/json

{"address":"58 WATERTON AVE\nMATRAVILLE NSW 2036"}
```

Expect **`200`** with **`result`** and **`meta`** when Vertex and billing are enabled. If the submitter enabled **`ADDRESSPILOT_API_SECRET`**, add header `x-addresspilot-api-secret` (see `.env.example`).

---

## 4. Repo map (evidence)

| Topic | Location |
|--------|----------|
| ADK agent + Vertex / API key resolution | `src/lib/adkAddressAgent.ts` |
| Verify route + schema + strict mode | `src/app/api/verify-address/route.ts` |
| MCP child process + `insert-many` | `src/lib/mcpClient.ts`, `src/app/api/agent-action/route.ts` |
| Track naming (MongoDB mission copy) | `src/lib/hackathonConfig.ts` |
| Readiness script | `scripts/hackathon-check.mjs` |

---

## 5. Submitter checklist

Full checklist (env, MCP, assets, safety): [`HACKATHON_SUBMISSION.md`](./HACKATHON_SUBMISSION.md).