"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { envSonarrUrl, normalizeSonarrUrl } from "@/lib/config";
import { clearSession, writeSession } from "@/lib/session";
import { checkConnection } from "@/lib/sonarr/client";
import { signInWithCredentials } from "@/lib/sonarr/credentials";
import { clearSignInFailures, recordSignInFailure, signInBlockedFor } from "@/lib/rate-limit";
import { clientIp, isPublic } from "@/lib/request";

export type LoginState = {
  error?: string;
  url?: string;
  username?: string;
};

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const h = await headers();
  const fixedUrl = envSonarrUrl();
  const rawUrl = fixedUrl ?? String(formData.get("url") ?? "");
  const url = normalizeSonarrUrl(rawUrl);
  const username = String(formData.get("username") ?? "").trim();
  const back = { url: fixedUrl ? undefined : rawUrl, username };

  // From the internet, only the Sonarr set in SONARR_URL can be used. Otherwise anyone could
  // make this server connect to any address on the home network.
  if (!fixedUrl && isPublic(h)) return { ...back, error: PUBLIC_NEEDS_URL };

  const ip = clientIp(h);
  const wait = signInBlockedFor(ip);
  if (wait) return { ...back, error: `Too many failed sign-ins. Try again in ${wait} minute${wait === 1 ? "" : "s"}.` };

  const result = await verify(url, username, String(formData.get("password") ?? ""));
  if (!result.ok) {
    recordSignInFailure(ip);
    // A short pause makes guessing slower without bothering a person.
    await new Promise((r) => setTimeout(r, 750));
    return { ...back, error: result.error };
  }
  clearSignInFailures(ip);
  await writeSession({ url, apiKey: result.apiKey });
  redirect("/");
}

const PUBLIC_NEEDS_URL =
  "Signing in from outside your home network needs SONARR_URL set on the server. Add it to the .env file and restart the app.";

async function verify(
  url: string,
  username: string,
  password: string,
): Promise<{ ok: true; apiKey: string } | { ok: false; error: string }> {
  if (!url) return { ok: false, error: "Enter your Sonarr address." };
  try {
    new URL(url);
  } catch {
    return { ok: false, error: "That address doesn't look right." };
  }
  if (!username) return { ok: false, error: "Enter your Sonarr username." };
  if (!password) return { ok: false, error: "Enter your Sonarr password." };

  const result = await signInWithCredentials(url, username, password);
  if (!result.ok) return result;
  const check = await checkConnection({ url, apiKey: result.apiKey });
  return check.ok ? result : { ok: false, error: check.error };
}

export async function signOut() {
  await clearSession();
  redirect("/login");
}
