import { cover, type Cover } from "./sonarr/images";
import type { SeriesStatus, SeriesType, SonarrLookupSeries } from "./sonarr/types";

/** One show from a lookup, trimmed to what the Add page shows. */
export type LookupResult = {
  tvdbId: number;
  title: string;
  year: number;
  network: string | null;
  status: SeriesStatus;
  overview: string | null;
  seasonCount: number;
  runtime: number | null;
  genres: string[];
  certification: string | null;
  rating: number | null;
  poster: Cover;
  /** Folder name Sonarr will create under the root folder. */
  folder: string | null;
  seriesType: SeriesType;
  /** The show's id when it is already in the library. */
  libraryId: number | null;
};

export function toLookupResult(s: SonarrLookupSeries, libraryIds: ReadonlyMap<number, number>): LookupResult {
  let poster = cover(s.images, "poster", 250);
  if (!poster.src && s.remotePoster && /^https:\/\//i.test(s.remotePoster)) poster = { src: s.remotePoster, fallback: null };
  return {
    tvdbId: s.tvdbId,
    title: s.title,
    year: s.year,
    network: s.network || null,
    status: s.status,
    overview: s.overview?.trim() || null,
    seasonCount: s.statistics?.seasonCount ?? s.seasons?.filter((x) => x.seasonNumber > 0).length ?? 0,
    runtime: s.runtime || null,
    genres: s.genres ?? [],
    certification: s.certification || null,
    rating: s.ratings?.votes ? s.ratings.value : null,
    poster,
    folder: s.folder || null,
    seriesType: s.seriesType ?? "standard",
    libraryId: s.id && s.id > 0 ? s.id : (libraryIds.get(s.tvdbId) ?? null),
  };
}

/** Sonarr's monitor choices when adding a show, in the order its own form lists them. */
export const MONITOR_OPTIONS = [
  { id: "all", label: "All episodes", help: "Every episode except specials." },
  { id: "future", label: "Future episodes", help: "Only episodes that haven't aired yet." },
  { id: "missing", label: "Missing episodes", help: "Episodes without files, plus ones that haven't aired yet." },
  { id: "existing", label: "Existing episodes", help: "Episodes that already have files, plus ones that haven't aired yet." },
  { id: "recent", label: "Recent episodes", help: "Episodes from the last 90 days, plus future ones." },
  { id: "pilot", label: "Pilot only", help: "Only the first episode of the first season." },
  { id: "firstSeason", label: "First season", help: "Every episode of the first season. Other seasons are ignored." },
  { id: "lastSeason", label: "Last season", help: "Every episode of the latest season." },
  { id: "monitorSpecials", label: "Monitor specials", help: "Monitors specials without changing other episodes." },
  { id: "unmonitorSpecials", label: "Unmonitor specials", help: "Unmonitors specials without changing other episodes." },
  { id: "none", label: "None", help: "Nothing is monitored. You can pick episodes later." },
] as const;

export type MonitorOption = (typeof MONITOR_OPTIONS)[number]["id"];

export const SERIES_TYPES: { id: SeriesType; label: string; help: string }[] = [
  { id: "standard", label: "Standard", help: "Episodes named with season and episode numbers (S01E05)." },
  { id: "daily", label: "Daily", help: "Episodes named by air date (2026-05-25), like talk shows." },
  { id: "anime", label: "Anime", help: "Episodes named with absolute numbers (episode 105)." },
];

export type AddSeriesInput = {
  tvdbId: number;
  rootFolderPath: string;
  qualityProfileId: number;
  monitor: MonitorOption;
  monitorNewItems: "all" | "none";
  seriesType: SeriesType;
  seasonFolder: boolean;
  tagIds: number[];
  /** Tags typed in the form that don't exist yet; created before the show is added. */
  newTags: string[];
};

/** Root folder path + show folder, using the separator the root folder uses (backslash or forward slash). */
export function joinPath(root: string, folder: string | null): string {
  if (!folder) return root;
  const sep = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  return root.endsWith(sep) ? `${root}${folder}` : `${root}${sep}${folder}`;
}
