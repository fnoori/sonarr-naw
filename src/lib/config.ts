import "server-only";
import { randomBytes } from "node:crypto";

/** Removes whitespace and trailing slashes, and adds http:// when no scheme is given. */
export function normalizeSonarrUrl(raw: string): string {
  let url = raw.trim();
  if (!url) return url;
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  return url.replace(/\/+$/, "");
}

/** Sonarr address fixed by the SONARR_URL environment variable, if set. */
export function envSonarrUrl(): string | null {
  const url = process.env.SONARR_URL?.trim();
  return url ? normalizeSonarrUrl(url) : null;
}

/** Sonarr connection fixed by environment variables, if both are set. */
export function envConnection(): { url: string; apiKey: string } | null {
  const url = process.env.SONARR_URL?.trim();
  const apiKey = process.env.SONARR_API_KEY?.trim();
  if (!url || !apiKey) return null;
  return { url: normalizeSonarrUrl(url), apiKey };
}

const globalForSecret = globalThis as unknown as { __sessionSecret?: string };

/**
 * Secret used to encrypt the session cookie. Falls back to a random value per
 * process (sign-ins then last until the container restarts).
 */
export function sessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 32) return fromEnv;
  if (!globalForSecret.__sessionSecret) {
    if (fromEnv) {
      console.warn("SESSION_SECRET must be at least 32 characters; using a temporary secret instead.");
    } else {
      console.warn("SESSION_SECRET is not set; using a temporary secret. Sign-ins will end when the server restarts.");
    }
    globalForSecret.__sessionSecret = randomBytes(32).toString("hex");
  }
  return globalForSecret.__sessionSecret;
}

export function secureCookies(): boolean {
  return process.env.SECURE_COOKIES === "true";
}
