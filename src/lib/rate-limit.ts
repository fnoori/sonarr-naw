import "server-only";

const WINDOW_MS = 15 * 60 * 1000;
/** Failed sign-ins allowed from one IP address in the window. */
const PER_IP = 5;
/** Failed sign-ins allowed from everyone together in the window, in case IP addresses are spoofed. */
const OVERALL = 30;

const g = globalThis as unknown as { __signInFailures?: Map<string, number[]> };
const failures = (g.__signInFailures ??= new Map<string, number[]>());

function recent(key: string, now: number): number[] {
  const list = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) failures.set(key, list);
  else failures.delete(key);
  return list;
}

/** Minutes until sign-in is allowed again for this IP, or 0 if it's allowed now. */
export function signInBlockedFor(ip: string, now = Date.now()): number {
  for (const [key, limit] of [[`ip:${ip}`, PER_IP], ["all", OVERALL]] as const) {
    const list = recent(key, now);
    if (list.length >= limit) return Math.max(1, Math.ceil((list[0] + WINDOW_MS - now) / 60000));
  }
  return 0;
}

export function recordSignInFailure(ip: string, now = Date.now()): void {
  for (const key of [`ip:${ip}`, "all"]) failures.set(key, [...recent(key, now), now]);
}

export function clearSignInFailures(ip: string): void {
  failures.delete(`ip:${ip}`);
}
