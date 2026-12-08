import type { NextRequest } from "next/server";
import { toRelease } from "@/lib/releases";
import { findConnection, searchReleases, SonarrError, type ReleaseQuery } from "@/lib/sonarr/client";

// Interactive searches can run for minutes while Sonarr waits on every indexer.
export const maxDuration = 200;

const positiveInt = (v: string | null) => {
  const n = Number(v);
  return v !== null && v !== "" && Number.isInteger(n) && n >= 0 ? n : null;
};

/**
 * GET /api/releases?episodeId=N or ?seriesId=N&season=N → Release[].
 * Interactive search only: Sonarr asks its indexers and returns what they have. Nothing is grabbed.
 */
export async function GET(request: NextRequest) {
  const conn = await findConnection();
  if (!conn) return Response.json({ error: "You're signed out. Sign in again and retry." }, { status: 401 });

  const sp = request.nextUrl.searchParams;
  const episodeId = positiveInt(sp.get("episodeId"));
  const seriesId = positiveInt(sp.get("seriesId"));
  const season = positiveInt(sp.get("season"));
  let query: ReleaseQuery;
  if (episodeId) query = { episodeId };
  else if (seriesId && season !== null) query = { seriesId, seasonNumber: season };
  else return Response.json({ error: "Pass episodeId, or seriesId and season." }, { status: 400 });

  try {
    const releases = await searchReleases(conn, query, request.signal);
    return Response.json(releases.map(toRelease), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof SonarrError) {
      const status = err.status === 401 ? 401 : err.status === 504 ? 504 : err.status === 499 ? 499 : 502;
      return Response.json({ error: err.message }, { status });
    }
    throw err;
  }
}
