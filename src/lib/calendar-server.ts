import "server-only";
import type { CalendarEpisode } from "./calendar";
import { getCalendar, getQueueDetails, type Connection } from "./sonarr/client";
import { cover } from "./sonarr/images";
import type { SonarrQueueItem } from "./sonarr/types";

/** Episodes airing in [start, end), shaped for the calendar, with download progress when queued. */
export async function loadCalendar(conn: Connection, start: Date, end: Date): Promise<CalendarEpisode[]> {
  const [episodes, queue] = await Promise.all([
    getCalendar(conn, start, end),
    // The queue only adds progress bars; the calendar still works without it.
    getQueueDetails(conn).catch((err: unknown) => {
      console.error(`[sonarr] Couldn't load the download queue: ${err instanceof Error ? err.message : String(err)}`);
      return [] as SonarrQueueItem[];
    }),
  ]);

  const downloads = new Map<number, CalendarEpisode["download"]>();
  for (const item of queue) {
    if (!item.episodeId) continue;
    const progress = item.size ? Math.max(0, Math.min(1, 1 - (item.sizeleft ?? 0) / item.size)) : 0;
    downloads.set(item.episodeId, { progress, state: item.trackedDownloadState ?? item.status ?? null });
  }

  const startMs = start.getTime();
  const endMs = end.getTime();
  return episodes
    .filter((ep) => {
      // Sonarr's range is inclusive at both ends; keep it half-open so ranges don't overlap.
      const t = ep.airDateUtc ? Date.parse(ep.airDateUtc) : NaN;
      return !Number.isNaN(t) && t >= startMs && t < endMs;
    })
    .map((ep) => ({
      id: ep.id,
      seriesId: ep.seriesId,
      seriesTitle: ep.series?.title ?? "Unknown show",
      network: ep.series?.network || null,
      poster: cover(ep.series?.images, "poster", 250),
      seasonNumber: ep.seasonNumber,
      episodeNumber: ep.episodeNumber,
      title: ep.title || "TBA",
      overview: ep.overview || null,
      airDateUtc: ep.airDateUtc ?? null,
      runtime: ep.runtime || ep.series?.runtime || 0,
      hasFile: ep.hasFile,
      monitored: ep.monitored,
      seriesMonitored: ep.series?.monitored ?? true,
      finaleType: ep.finaleType ?? null,
      download: ep.hasFile ? null : (downloads.get(ep.id) ?? null),
    }));
}
