type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const inflight = new Map<string, number>();
let globalInflight = 0;

export const MAX_GLOBAL_SCANS = 1;
export const MAX_CLIENT_SCANS = 1;
export const MAX_CLIENT_SCANS_PER_WINDOW = 3;
export const MAX_GLOBAL_SCANS_PER_WINDOW = 6;
export const SCAN_WINDOW_MS = 10 * 60_000;

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "local";
}

export function takeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }
  if (current.count >= limit) {
    return { ok: false, retryAfter: Math.ceil((current.resetAt - now) / 1000) };
  }
  current.count += 1;
  return { ok: true, retryAfter: 0 };
}

export function beginScan(key: string, maxConcurrent = MAX_CLIENT_SCANS): boolean {
  const current = inflight.get(key) ?? 0;
  if (current >= maxConcurrent) return false;
  if (globalInflight >= MAX_GLOBAL_SCANS) return false;
  inflight.set(key, current + 1);
  globalInflight += 1;
  return true;
}

export function endScan(key: string): void {
  const current = inflight.get(key) ?? 0;
  if (current <= 1) inflight.delete(key);
  else inflight.set(key, current - 1);
  if (globalInflight > 0) globalInflight -= 1;
}
