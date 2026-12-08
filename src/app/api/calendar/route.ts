import type { NextRequest } from "next/server";
import { MAX_RANGE_DAYS } from "@/lib/calendar";
import { loadCalendar } from "@/lib/calendar-server";
import { findConnection, SonarrError } from "@/lib/sonarr/client";

/** GET /api/calendar?start=<ISO>&end=<ISO> → CalendarEpisode[] airing in [start, end). */
export async function GET(request: NextRequest) {
  const conn = await findConnection();
  if (!conn) return Response.json({ error: "Not signed in" }, { status: 401 });

  const start = new Date(request.nextUrl.searchParams.get("start") ?? "");
  const end = new Date(request.nextUrl.searchParams.get("end") ?? "");
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return Response.json({ error: "start and end must be ISO dates, with end after start" }, { status: 400 });
  }
  if (end.getTime() - start.getTime() > MAX_RANGE_DAYS * 86_400_000) {
    return Response.json({ error: `Ranges are limited to ${MAX_RANGE_DAYS} days` }, { status: 400 });
  }

  try {
    const episodes = await loadCalendar(conn, start, end);
    return Response.json(episodes, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof SonarrError) return Response.json({ error: err.message }, { status: err.status === 401 ? 401 : 502 });
    throw err;
  }
}
