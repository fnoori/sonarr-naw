import "server-only";
import { headers } from "next/headers";

type HeaderBag = Pick<Headers, "get">;

/**
 * True when the request came in through Cloudflare (for example a Cloudflare Tunnel),
 * which adds these headers to every request it forwards. Someone on the home network
 * could add them too, but that only makes this app stricter with them.
 */
export function isPublic(h: HeaderBag): boolean {
  return Boolean(h.get("cf-connecting-ip") || h.get("cf-ray"));
}

export async function isPublicRequest(): Promise<boolean> {
  return isPublic(await headers());
}

/** Best guess at the visitor's IP address, used only to slow down password guessing. */
export function clientIp(h: HeaderBag): string {
  return (
    h.get("cf-connecting-ip")?.trim() ||
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "direct"
  );
}

/** True when the request served over HTTPS, as reported by a proxy in front of the app. */
export function isHttps(h: HeaderBag): boolean {
  return h.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
}

/**
 * Rejects cross-site requests. Browsers always send Origin on POST, so a request from
 * another site has an Origin whose host differs from this app's.
 */
export function isSameOrigin(h: HeaderBag): boolean {
  const origin = h.get("origin");
  if (!origin) return true;
  const host = h.get("x-forwarded-host")?.split(",")[0]?.trim() || h.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
