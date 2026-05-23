import { NextResponse } from "next/server";

const bucketVerify = new Map<string, number[]>();
const bucketAgent = new Map<string, number[]>();

function getClientKey(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) {
    const first = xf.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function pruneAndAllow(bucket: Map<string, number[]>, key: string, maxPerMinute: number): boolean {
  if (maxPerMinute <= 0) return true;
  const now = Date.now();
  const start = now - 60_000;
  let stamps = bucket.get(key) ?? [];
  stamps = stamps.filter((t) => t > start);
  if (stamps.length >= maxPerMinute) {
    bucket.set(key, stamps);
    return false;
  }
  stamps.push(now);
  bucket.set(key, stamps);
  return true;
}

function readLimit(envName: string, fallback: number): number {
  const v = process.env[envName]?.trim();
  if (v === undefined || v === "") return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
}

export function getVerifyRateLimitPerMinute(): number {
  return readLimit("ADDRESSPILOT_RATE_LIMIT_VERIFY_PER_MINUTE", 60);
}

export function getAgentRateLimitPerMinute(): number {
  return readLimit("ADDRESSPILOT_RATE_LIMIT_AGENT_PER_MINUTE", 30);
}

/** Optional shared secret: if `ADDRESSPILOT_API_SECRET` is set, require header or Bearer. */
export function assertApiSecret(req: Request): NextResponse | null {
  const secret = process.env.ADDRESSPILOT_API_SECRET?.trim();
  if (!secret) return null;

  const header = req.headers.get("x-addresspilot-api-secret")?.trim();
  const auth = req.headers.get("authorization")?.trim();
  const bearer =
    auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : undefined;
  const provided = header || bearer;
  if (provided === secret) return null;

  return NextResponse.json(
    {
      error:
        "API secret required. Send header x-addresspilot-api-secret or Authorization: Bearer <secret>. For browser demos set NEXT_PUBLIC_ADDRESSPILOT_API_SECRET to the same value (demo-only).",
      code: "API_SECRET_REQUIRED",
    },
    { status: 401 },
  );
}

export function assertVerifyRateLimit(req: Request): NextResponse | null {
  const key = getClientKey(req);
  const max = getVerifyRateLimitPerMinute();
  if (pruneAndAllow(bucketVerify, key, max)) return null;
  return NextResponse.json(
    {
      error: `Too many verification requests. Limit is ${max} per minute per client.`,
      code: "RATE_LIMIT_VERIFY",
    },
    { status: 429, headers: { "Retry-After": "60" } },
  );
}

export function assertAgentRateLimit(req: Request): NextResponse | null {
  const key = getClientKey(req);
  const max = getAgentRateLimitPerMinute();
  if (pruneAndAllow(bucketAgent, key, max)) return null;
  return NextResponse.json(
    {
      error: `Too many agent-action requests. Limit is ${max} per minute per client.`,
      code: "RATE_LIMIT_AGENT",
      result: { ok: false, message: "Rate limited." },
    },
    { status: 429, headers: { "Retry-After": "60" } },
  );
}
