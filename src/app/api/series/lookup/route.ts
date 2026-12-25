import type { NextRequest } from "next/server";
import { toLookupResult } from "@/lib/add-series";
import { mergeNumericResults, numericId, toLookupTerm } from "@/lib/lookup-term";
import { type Connection, findConnection, getAllSeries, lookupSeries, SonarrError } from "@/lib/sonarr/client";
import type { SonarrLookupSeries } from "@/lib/sonarr/types";

/** GET /api/series/lookup?term=… → LookupResult[]. Read-only: asks Sonarr's metadata source, never indexers. */
export async function GET(request: NextRequest) {
  const conn = await findConnection();
  if (!conn) return Response.json({ error: "You're signed out. Sign in again and retry." }, { status: 401 });

  const term = toLookupTerm(request.nextUrl.searchParams.get("term") ?? "");
  if (term.length < 2 || term.length > 200) return Response.json([], { headers: { "Cache-Control": "no-store" } });

  try {
    const [results, library] = await Promise.all([lookup(conn, term, request.signal), getAllSeries(conn)]);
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

async function lookup(conn: Connection, term: string, signal: AbortSignal): Promise<SonarrLookupSeries[]> {
  const id = numericId(term);
  if (id === null) return lookupSeries(conn, term, signal);

  // Either lookup may fail on its own; only report an error when nothing was found because of it.
  const [byTitle, byId] = await Promise.allSettled([lookupSeries(conn, term, signal), lookupSeries(conn, `tvdb:${id}`, signal)]);
  const results = mergeNumericResults(id, term, byTitle.status === "fulfilled" ? byTitle.value : [], byId.status === "fulfilled" ? byId.value : []);
  if (results.length === 0 && byTitle.status === "rejected") throw byTitle.reason;
  return results;
}
