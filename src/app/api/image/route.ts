import type { NextRequest } from "next/server";
import { findConnection, sonarrFetch } from "@/lib/sonarr/client";

// Only Sonarr's cached cover art can be fetched through this route.
const ALLOWED = /^\/MediaCover\/(\d+)\/([a-z]+(?:-\d+)?\.(?:jpg|jpeg|png|webp|gif))$/i;

export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get("path") ?? "";
  const match = ALLOWED.exec(path);
  if (!match) return new Response("Bad image path", { status: 400 });
  const [, seriesId, file] = match;

  const conn = await findConnection();
  if (!conn) return new Response("Not signed in", { status: 401 });

  // Sonarr's API endpoint accepts the API key. The plain /MediaCover path is part of
  // Sonarr's web UI and may need a browser login, so it's only a last resort.
  const original = file.replace(/-\d+(\.[a-z]+)$/i, "$1");
  const candidates = [`/api/v3/mediacover/${seriesId}/${file}`];
  if (original !== file) candidates.push(`/api/v3/mediacover/${seriesId}/${original}`);
  candidates.push(path);

  const tried: string[] = [];
  for (const candidate of candidates) {
    let upstream: Response;
    try {
      upstream = await sonarrFetch(conn, candidate, { headers: { Accept: "image/*" }, quiet: true });
    } catch {
      return new Response("Sonarr unreachable", { status: 502 });
    }
    const type = upstream.headers.get("Content-Type") ?? "";
    if (upstream.ok && upstream.body && type.startsWith("image/")) {
      return new Response(upstream.body, {
        headers: {
          "Content-Type": type,
          // URLs carry Sonarr's lastWrite stamp, so they can be cached for a long time.
          "Cache-Control": "private, max-age=2592000, immutable",
        },
      });
    }
    await upstream.body?.cancel();
    tried.push(`${candidate} -> ${upstream.status}${upstream.ok ? ` (${type || "no content type"})` : ""}`);
  }

  console.error(`[sonarr] Couldn't load cover art from ${conn.url}: ${tried.join(", ")}`);
  return new Response("Image not found", { status: 404 });
}
