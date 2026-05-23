/** Avoid logging full street-level PII in server logs. */
export function redactAddressForLog(raw: string, head = 8, tail = 6): string {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s) return "[empty]";
  if (s.length <= head + tail + 3) return `[len:${s.length}]`;
  return `[len:${s.length}] ${s.slice(0, head)}…${s.slice(-tail)}`;
}
