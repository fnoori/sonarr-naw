// Subset of the Sonarr v4 API (/api/v3) used by this app.

export type SonarrImage = {
  coverType: "poster" | "fanart" | "banner" | "screenshot" | "headshot" | "clearlogo" | "unknown";
  url?: string;
  remoteUrl?: string;
};

export type SeasonStatistics = {
  nextAiring?: string;
  previousAiring?: string;
  episodeFileCount: number;
  episodeCount: number;
  totalEpisodeCount: number;
  sizeOnDisk: number;
  percentOfEpisodes: number;
};

export type SonarrSeason = {
  seasonNumber: number;
  monitored: boolean;
  statistics?: SeasonStatistics;
};

export type SeriesStatus = "continuing" | "ended" | "upcoming" | "deleted";

export type SonarrSeries = {
  id: number;
  tvdbId?: number;
  title: string;
  /** Folder on the Sonarr host. */
  path?: string;
  sortTitle: string;
  status: SeriesStatus;
  ended?: boolean;
  overview?: string;
  network?: string;
  airTime?: string;
  images: SonarrImage[];
  seasons: SonarrSeason[];
  year: number;
  runtime: number;
  monitored: boolean;
  qualityProfileId?: number;
  genres: string[];
  certification?: string;
  added: string;
  nextAiring?: string;
  previousAiring?: string;
  ratings?: { votes: number; value: number };
  statistics?: SeasonStatistics & { seasonCount: number };
};

export type SonarrEpisode = {
  id: number;
  seriesId: number;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  airDate?: string;
  airDateUtc?: string;
  overview?: string;
  hasFile: boolean;
  monitored: boolean;
  runtime?: number;
  finaleType?: string;
  /** Present when fetched with includeEpisodeFile=true and the episode has a file. */
  episodeFile?: SonarrEpisodeFile;
};

export type SonarrEpisodeFile = {
  id: number;
  size?: number;
  quality?: { quality?: { id?: number; name?: string; source?: string; resolution?: number } };
};

export type SonarrSystemStatus = {
  appName?: string;
  version: string;
  instanceName?: string;
};

/** An episode from /api/v3/calendar with includeSeries=true. */
export type SonarrCalendarEpisode = SonarrEpisode & { series?: SonarrSeries };

/** An item from /api/v3/queue/details. */
export type SonarrQueueItem = {
  id: number;
  seriesId?: number;
  episodeId?: number;
  size?: number;
  sizeleft?: number;
  status?: string;
  trackedDownloadState?: string;
  timeleft?: string;
};

/** A release from /api/v3/release (interactive search). Only the fields this app reads. */
export type SonarrRelease = {
  guid: string;
  indexerId: number;
  indexer?: string;
  title: string;
  releaseGroup?: string;
  quality?: { quality?: { id?: number; name?: string; source?: string; resolution?: number } };
  qualityWeight?: number;
  releaseWeight?: number;
  size?: number;
  age?: number;
  ageHours?: number;
  ageMinutes?: number;
  publishDate?: string;
  seeders?: number | null;
  leechers?: number | null;
  protocol?: "torrent" | "usenet" | "unknown" | string;
  approved?: boolean;
  temporarilyRejected?: boolean;
  rejected?: boolean;
  downloadAllowed?: boolean;
  /** Plain sentences in Sonarr v4; tolerate objects in case a later version changes the shape. */
  rejections?: (string | { message?: string; reason?: string })[];
  customFormats?: { id?: number; name?: string }[];
  customFormatScore?: number;
  languages?: { id?: number; name?: string }[];
  infoUrl?: string | null;
  /** A bitmask in Sonarr v4; older versions sent an array of names. */
  indexerFlags?: number | string[];
  fullSeason?: boolean;
  seasonNumber?: number;
  mappedSeasonNumber?: number;
  mappedEpisodeNumbers?: number[];
  episodeNumbers?: number[];
  episodeRequested?: boolean;
};

/** A show from /api/v3/series/lookup. Sent back to Sonarr whole when adding it. */
export type SonarrLookupSeries = Omit<SonarrSeries, "id" | "added"> & {
  id?: number;
  tvdbId: number;
  imdbId?: string;
  tmdbId?: number;
  titleSlug?: string;
  folder?: string;
  path?: string;
  remotePoster?: string;
  seriesType?: SeriesType;
  added?: string;
};

export type SeriesType = "standard" | "daily" | "anime";

export type SonarrRootFolder = { id: number; path: string; accessible?: boolean; freeSpace?: number };
export type SonarrQualityProfile = { id: number; name: string };
export type SonarrTag = { id: number; label: string };
