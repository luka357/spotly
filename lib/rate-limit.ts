// Requests per minute, per visitor. Used by /api/chat and /api/speak (CLAUDE.md, rule 4).
//
// A simple counter in memory: visitor IP → times of their recent requests.
// Good enough for a proof of concept. (On Vercel each server instance has its own memory,
// so the limit is per instance, not perfectly global.)

const buckets = new Map<string, number[]>();

/** true = this visitor already made `perMinute` requests to `name` in the last minute. */
export function isRateLimited(request: Request, name: string, perMinute: number): boolean {
  const key = `${name}:${clientIp(request)}`;
  const now = Date.now();
  const lastMinute = (buckets.get(key) ?? []).filter((time) => now - time < 60_000);
  if (lastMinute.length >= perMinute) return true;
  lastMinute.push(now);
  buckets.set(key, lastMinute);
  return false;
}

function clientIp(request: Request): string {
  // Vercel puts the visitor's IP first in this header
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}
