// Interactive search results, shaped for the UI. Safe to import from client components.

import type { SonarrRelease } from "./sonarr/types";

export type Release = {
  /** guid + indexerId: what Sonarr needs to grab it. */
  key: string;
  guid: string;
  indexerId: number;
  indexer: string;
  title: string;
  group: string | null;
  quality: string;
  resolution: number;
  qualityWeight: number;
  /** Sonarr's own ranking; lower is better. */
  rank: number;
  size: number;
  /** Minutes since the release was posted. */
  ageMinutes: number;
  seeders: number | null;
  leechers: number | null;
  protocol: "torrent" | "usenet" | "unknown";
  approved: boolean;
  /** Rejected only for now, e.g. held back by a delay profile. */
  delayed: boolean;
  rejections: string[];
  customFormats: string[];
  score: number;
  languages: string[];
  infoUrl: string | null;
  flags: string[];
  fullSeason: boolean;
  seasonNumber: number | null;
  episodeNumbers: number[];
};

// Sonarr v4's IndexerFlags enum.
const FLAG_NAMES: [number, string][] = [
  [1, "Freeleech"],
  [2, "Halfleech"],
  [4, "Double upload"],
  [8, "Golden"],
  [16, "Approved"],
  [32, "Internal"],
  [64, "Scene"],
  [128, "Freeleech 75%"],
  [256, "Freeleech 25%"],
  [512, "Nuked"],
];

function flagNames(flags: SonarrRelease["indexerFlags"]): string[] {
  if (Array.isArray(flags)) return flags.map((f) => f.replace(/^[A-Z]+_/, "").replace(/([a-z])([A-Z])/g, "$1 $2"));
  if (typeof flags !== "number" || flags <= 0) return [];
  return FLAG_NAMES.filter(([bit]) => (flags & bit) !== 0).map(([, name]) => name);
}

function ageInMinutes(r: SonarrRelease): number {
  if (r.publishDate) {
    const t = Date.parse(r.publishDate);
    if (!Number.isNaN(t)) return Math.max(0, (Date.now() - t) / 60_000);
  }
  if (typeof r.ageMinutes === "number") return r.ageMinutes;
  if (typeof r.ageHours === "number") return r.ageHours * 60;
  return (r.age ?? 0) * 1440;
}

/** Trims Sonarr's release to what the UI shows. */
export function toRelease(r: SonarrRelease, index: number): Release {
  const q = r.quality?.quality;
  const protocol = r.protocol === "torrent" || r.protocol === "usenet" ? r.protocol : "unknown";
  const rejections = (r.rejections ?? [])
    .map((x) => (typeof x === "string" ? x : (x?.message ?? x?.reason ?? "")))
    .filter(Boolean);
  const approved = r.approved ?? rejections.length === 0;
  return {
    key: `${r.indexerId}:${r.guid}`,
    guid: r.guid,
    indexerId: r.indexerId,
    indexer: r.indexer || "Unknown indexer",
    title: r.title,
    group: r.releaseGroup || null,
    quality: q?.name || "Unknown",
    resolution: q?.resolution ?? 0,
    qualityWeight: r.qualityWeight ?? 0,
    rank: r.releaseWeight ?? index,
    size: r.size ?? 0,
    ageMinutes: ageInMinutes(r),
    seeders: protocol === "torrent" ? (r.seeders ?? null) : null,
    leechers: protocol === "torrent" ? (r.leechers ?? null) : null,
    protocol,
    approved,
    delayed: !approved && r.temporarilyRejected === true,
    rejections,
    customFormats: (r.customFormats ?? []).map((c) => c.name ?? "").filter(Boolean),
    score: r.customFormatScore ?? 0,
    languages: (r.languages ?? []).map((l) => l.name ?? "").filter(Boolean),
    infoUrl: r.infoUrl && /^https?:\/\//i.test(r.infoUrl) ? r.infoUrl : null,
    flags: flagNames(r.indexerFlags),
    fullSeason: r.fullSeason === true,
    seasonNumber: r.mappedSeasonNumber ?? r.seasonNumber ?? null,
    episodeNumbers: r.mappedEpisodeNumbers ?? r.episodeNumbers ?? [],
  };
}

export type SortKey = "rank" | "quality" | "size" | "age" | "seeders" | "score";
export type SortDir = "asc" | "desc";

export const SORT_LABELS: Record<SortKey, string> = {
  rank: "Ranked",
  quality: "Quality",
  size: "Size",
  age: "Age",
  seeders: "Seeders",
  score: "Score",
};

/** The direction each sort starts in: best first. */
export const NATURAL_DIR: Record<SortKey, SortDir> = {
  rank: "asc",
  quality: "desc",
  size: "desc",
  age: "asc",
  seeders: "desc",
  score: "desc",
};

const sortValue: Record<SortKey, (r: Release) => number> = {
  rank: (r) => r.rank,
  quality: (r) => r.qualityWeight,
  size: (r) => r.size,
  age: (r) => r.ageMinutes,
  seeders: (r) => r.seeders ?? -1,
  score: (r) => r.score,
};

export function sortReleases(list: Release[], key: SortKey, dir: SortDir): Release[] {
  const get = sortValue[key];
  const sign = dir === "asc" ? 1 : -1;
  // Ties fall back to Sonarr's ranking so the order stays stable and sensible.
  return [...list].sort((a, b) => sign * (get(a) - get(b)) || a.rank - b.rank);
}

export type Filters = {
  approvedOnly: boolean;
  qualities: string[];
  protocol: "all" | "torrent" | "usenet";
  indexer: string | null;
  text: string;
};

export const NO_FILTERS: Filters = { approvedOnly: false, qualities: [], protocol: "all", indexer: null, text: "" };

const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function filterReleases(list: Release[], f: Filters): Release[] {
  const words = normalize(f.text).split(/\s+/).filter(Boolean);
  return list.filter(
    (r) =>
      (!f.approvedOnly || r.approved) &&
      (f.qualities.length === 0 || f.qualities.includes(qualityBucket(r))) &&
      (f.protocol === "all" || r.protocol === f.protocol) &&
      (!f.indexer || r.indexer === f.indexer) &&
      (words.length === 0 || words.every((w) => normalize(`${r.title} ${r.group ?? ""}`).includes(w))),
  );
}

/** The chip a release falls under in the quality filter: its resolution, or its name if it has none. */
export function qualityBucket(r: Release): string {
  return r.resolution > 0 ? `${r.resolution}p` : r.quality;
}

/** "45m", "6h", "12d", "1.4y". */
export function formatAge(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = hours / 24;
  if (days < 365) return `${Math.round(days)}d`;
  return `${(days / 365).toFixed(1)}y`;
}

/** The release Sonarr would grab on its own: the best-ranked approved one. */
export function bestKey(list: Release[]): string | null {
  let best: Release | null = null;
  for (const r of list) if (r.approved && (!best || r.rank < best.rank)) best = r;
  return best?.key ?? null;
}
