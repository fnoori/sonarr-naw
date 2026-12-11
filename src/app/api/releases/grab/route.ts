import { isSameOrigin } from "@/lib/request";
import { findConnection, grabRelease, type GrabContext, ReleaseExpiredError, SonarrError } from "@/lib/sonarr/client";

/** POST /api/releases/grab { guid, indexerId } → sends a release from an interactive search to the download client. */
export async function POST(request: Request) {
  if (!isSameOrigin(request.headers)) return Response.json({ error: "Cross-site request blocked." }, { status: 403 });
  const conn = await findConnection();
  if (!conn) return Response.json({ error: "You're signed out. Sign in again and retry." }, { status: 401 });

  let body: { guid?: unknown; indexerId?: unknown; episodeId?: unknown; seriesId?: unknown; seasonNumber?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const { guid, indexerId } = body;
  if (typeof guid !== "string" || guid.length === 0 || guid.length > 2000 || !Number.isInteger(indexerId) || (indexerId as number) <= 0) {
    return Response.json({ error: "Invalid release." }, { status: 400 });
  }

  const id = (v: unknown) => Number.isInteger(v) && (v as number) > 0;
  let context: GrabContext | undefined;
  if (body.episodeId !== undefined) {
    if (!id(body.episodeId)) return Response.json({ error: "Invalid release." }, { status: 400 });
    context = { episodeId: body.episodeId as number };
  } else if (body.seriesId !== undefined) {
    if (!id(body.seriesId) || !Number.isInteger(body.seasonNumber) || (body.seasonNumber as number) < 0) {
      return Response.json({ error: "Invalid release." }, { status: 400 });
    }
    context = { seriesId: body.seriesId as number, seasonNumber: body.seasonNumber as number };
  }

  try {
    await grabRelease(conn, guid, indexerId as number, context);
    return Response.json({ ok: true });
  } catch (err) {
    if (err instanceof ReleaseExpiredError) return Response.json({ error: err.message, expired: true }, { status: 410 });
    if (err instanceof SonarrError) return Response.json({ error: err.message }, { status: err.status === 401 ? 401 : 502 });
    throw err;
  }
}
