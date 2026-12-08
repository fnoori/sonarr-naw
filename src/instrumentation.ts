// Runs once when the server starts. Logs how Sonarr is configured so `docker logs` shows it.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const url = process.env.SONARR_URL?.trim();
  const hasKey = Boolean(process.env.SONARR_API_KEY?.trim());
  if (url && hasKey) {
    console.log(`[sonarr] Using SONARR_URL=${url} from the environment (no sign-in on the home network).`);
    if (process.env.ALLOW_PUBLIC_WITHOUT_SIGN_IN === "true") {
      console.warn("[sonarr] ALLOW_PUBLIC_WITHOUT_SIGN_IN is on: visitors through Cloudflare can use Sonarr without signing in.");
    } else {
      console.log("[sonarr] Visitors through Cloudflare (for example a Cloudflare Tunnel) still have to sign in.");
    }
    if (/\/\/(localhost|127\.|\[::1\])/i.test(url)) {
      console.warn(
        '[sonarr] SONARR_URL points at localhost. Inside Docker that is the container itself; use http://host.docker.internal:8989 or the host\'s network IP.',
      );
    }
  } else {
    if (url) console.log(`[sonarr] Using the sign-in screen, locked to SONARR_URL=${url}.`);
    else if (hasKey) console.warn("[sonarr] SONARR_API_KEY is set without SONARR_URL, so it's ignored. Using the sign-in screen.");
    else console.log("[sonarr] No SONARR_URL set; using the sign-in screen. Sign-in through Cloudflare is off until SONARR_URL is set.");
  }
  if (!process.env.SESSION_SECRET) console.warn("[sonarr] SESSION_SECRET is not set; sign-ins will end when the container restarts.");
}
