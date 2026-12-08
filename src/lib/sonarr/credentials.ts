import "server-only";
import { describeConnectError } from "./client";

type CredentialResult = { ok: true; apiKey: string } | { ok: false; error: string };

const TIMEOUT_MS = 8000;

/** "name=value" pairs from a response's Set-Cookie headers, ready to send back as a Cookie header. */
function cookieHeader(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ");
}

async function readApiKey(res: Response): Promise<string | null> {
  if (!res.ok) return null;
  try {
    const data = (await res.json()) as { apiKey?: unknown };
    return typeof data.apiKey === "string" && /^\S+$/.test(data.apiKey) ? data.apiKey : null;
  } catch {
    return null;
  }
}

/**
 * Checks a username and password with Sonarr's own sign-in page, then reads the
 * API key that Sonarr gives its web UI. Runs only on the server: the password is
 * never stored, and the key never reaches the browser.
 */
export async function signInWithCredentials(url: string, username: string, password: string): Promise<CredentialResult> {
  let login: Response;
  try {
    login = await fetch(`${url}/login`, {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "text/html" },
      body: new URLSearchParams({ username, password, rememberMe: "false" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    return { ok: false, error: describeConnectError(url, err) };
  }

  const location = login.headers.get("location") ?? "";
  if (login.status === 404 || login.status === 405) {
    return {
      ok: false,
      error: `${url} answered, but has no Sonarr sign-in page there. If you set a URL base in Sonarr (like /sonarr), add it to the end of the address.`,
    };
  }
  if (login.status < 300 || login.status >= 400 || !location) {
    if (login.status === 401) return { ok: false, error: "Sonarr couldn't sign you in. Check Sonarr's logs, or set SONARR_API_KEY in the app's .env file instead." };
    return { ok: false, error: `That address didn't answer like Sonarr (${login.status}). Check the port and URL base.` };
  }
  if (/[?&]lockoutUntil=/.test(location)) {
    return { ok: false, error: "Sonarr has paused sign-ins after too many wrong attempts. Wait a few minutes, then try again." };
  }
  if (/[?&]loginFailed=true/.test(location)) {
    return { ok: false, error: "Wrong username or password." };
  }

  // The credentials are good. Ask Sonarr for its API key the way its own web UI does.
  const cookie = cookieHeader(login);
  const attempts: Record<string, string>[] = [];
  if (cookie) attempts.push({ Cookie: cookie });
  // Sonarr set to Basic authentication ignores the sign-in cookie and wants the credentials on each request.
  attempts.push({ Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}` });

  for (const headers of attempts) {
    try {
      const res = await fetch(`${url}/initialize.json`, {
        headers: { ...headers, Accept: "application/json" },
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      });
      const apiKey = await readApiKey(res);
      if (apiKey) return { ok: true, apiKey };
    } catch (err) {
      return { ok: false, error: describeConnectError(url, err) };
    }
  }

  console.error(`[sonarr] Signed in at ${url}/login, but ${url}/initialize.json did not return an API key`);
  return {
    ok: false,
    error: "Sonarr accepted your password but didn't hand over its API key. This version of Sonarr may not support it, so set SONARR_API_KEY in the app's .env file instead.",
  };
}
