import "server-only";
import { cookies, headers } from "next/headers";
import { sealData, unsealData } from "iron-session";
import { secureCookies, sessionSecret } from "./config";
import { isHttps } from "./request";

export type SessionData = {
  url: string;
  apiKey: string;
};

const COOKIE_NAME = "sonarr_naw_session";
const MAX_AGE = 60 * 60 * 24 * 90; // 90 days

export async function readSession(): Promise<SessionData | null> {
  const sealed = (await cookies()).get(COOKIE_NAME)?.value;
  if (!sealed) return null;
  try {
    const data = await unsealData<Partial<SessionData>>(sealed, {
      password: sessionSecret(),
      ttl: MAX_AGE,
    });
    if (!data.url || !data.apiKey) return null;
    return { url: data.url, apiKey: data.apiKey };
  } catch {
    return null;
  }
}

/** Only callable from a Server Function or Route Handler. */
export async function writeSession(data: SessionData): Promise<void> {
  const sealed = await sealData(data, { password: sessionSecret(), ttl: MAX_AGE });
  (await cookies()).set(COOKIE_NAME, sealed, {
    httpOnly: true,
    sameSite: "lax",
    // HTTPS-only when SECURE_COOKIES is on, or when a proxy such as a Cloudflare Tunnel says it served this over HTTPS.
    secure: secureCookies() || isHttps(await headers()),
    path: "/",
    maxAge: MAX_AGE,
  });
}

/** Only callable from a Server Function or Route Handler. */
export async function clearSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}
