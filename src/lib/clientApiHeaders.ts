/** Headers for browser `fetch` to AddressPilot APIs (optional demo gate). */
export function addressPilotFetchHeaders(json = true): HeadersInit {
  const h: Record<string, string> = {};
  if (json) h["Content-Type"] = "application/json";
  const s = process.env.NEXT_PUBLIC_ADDRESSPILOT_API_SECRET?.trim();
  if (s) h["x-addresspilot-api-secret"] = s;
  return h;
}
