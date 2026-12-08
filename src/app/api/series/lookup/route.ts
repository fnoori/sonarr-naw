import type { NextRequest } from "next/server";
import { toLookupResult } from "@/lib/add-series";
import { findConnection, getAllSeries, lookupSeries, SonarrError } from "@/lib/sonarr/client";

/** GET /api/series/lookup?term=… → LookupResult[]. Read-only: asks Sonarr's metadata source, never indexers. */
export async function GET(request: NextRequest) {
  const conn = await findConnection();
  if (!conn) return Response.json({ error: "You're signed out. Sign in again and retry." }, { status: 401 });

  const term = request.nextUrl.searchParams.get("term")?.trim() ?? "";
  if (term.length < 2 || term.length > 200) return Response.json([], { headers: { "Cache-Control": "no-store" } });

  try {
    const [results, library] = await Promise.all([lookupSeries(conn, term, request.signal), getAllSeries(conn)]);
    const libraryIds = new Map(library.map((s) => [s.tvdbId ?? -1, s.id]));
    return Response.json(
      results.filter((s) => s.tvdbId).map((s) => toLookupResult(s, libraryIds)),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof SonarrError) {
      const status = err.status === 401 ? 401 : err.status === 499 ? 499 : err.status === 504 ? 504 : 502;
      return Response.json({ error: err.message }, { status });
    }
    throw err;
  }
}
