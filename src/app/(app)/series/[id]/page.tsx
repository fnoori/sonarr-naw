/* eslint-disable @next/next/no-img-element -- images stream from our own Sonarr proxy route */
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { ErrorPanel } from "@/components/error-panel";
import { Poster } from "@/components/poster";
import { AlertIcon, CheckIcon, ChevronDown, ClockIcon, DownloadIcon, MinusIcon } from "@/components/icons";
import { DeleteSeriesButton } from "@/components/series/delete-series";
import { QualityProfileRow } from "@/components/series/quality-profile";
import { SeriesFolderRow } from "@/components/series/series-folder";
import { EpisodeSearchButton, ReleaseSearchProvider, SeasonSearchButton } from "@/components/search/release-search";
import { ProgressBar, StatusBadge } from "@/components/status-badge";
import { formatAirDate, formatBytes } from "@/lib/format";
import { getEpisodes, getQualityProfiles, getQueueDetails, getRootFolders, getSeries, requireConnection, SonarrError } from "@/lib/sonarr/client";
import { cover } from "@/lib/sonarr/images";
import type { SonarrEpisode, SonarrQualityProfile, SonarrQueueItem, SonarrRootFolder, SonarrSeason, SonarrSeries } from "@/lib/sonarr/types";

export default function SeriesPage({ params, searchParams }: PageProps<"/series/[id]">) {
  return (
    <>
      <AppHeader back={{ href: "/", label: "Library" }} />
      <Suspense fallback={<SeriesSkeleton />}>
        <SeriesDetail params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SeriesDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id: rawId }, query] = await Promise.all([params, searchParams]);
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const conn = await requireConnection();
  let series: SonarrSeries | null;
  let episodes: SonarrEpisode[];
  let queue: SonarrQueueItem[];
  let profiles: SonarrQualityProfile[];
  let rootFolders: SonarrRootFolder[];
  try {
    [series, episodes, queue, profiles, rootFolders] = await Promise.all([
      getSeries(conn, id),
      getEpisodes(conn, id),
      // The queue only marks episodes as downloading; the page still works without it.
      getQueueDetails(conn).catch((err: unknown) => {
        console.error(`[sonarr] Couldn't load the download queue: ${err instanceof Error ? err.message : String(err)}`);
        return [] as SonarrQueueItem[];
      }),
      // Without profiles the page still shows; the profile row just can't be changed.
      getQualityProfiles(conn).catch((err: unknown) => {
        console.error(`[sonarr] Couldn't load quality profiles: ${err instanceof Error ? err.message : String(err)}`);
        return [] as SonarrQualityProfile[];
      }),
      // Root folders are only shortcuts in the folder picker.
      getRootFolders(conn).catch(() => [] as SonarrRootFolder[]),
    ]);
  } catch (err) {
    if (err instanceof SonarrError) return <ErrorPanel message={err.message} />;
    throw err;
  }
  if (!series) notFound();

  const now = new Date();
  const downloading = new Set(queue.filter((q) => q.seriesId === id && q.episodeId).map((q) => q.episodeId!));
  const fanart = cover(series.images, "fanart").src;
  const poster = cover(series.images, "poster", 500);
  const stats = series.statistics;

  const bySeason = new Map<number, SonarrEpisode[]>();
  for (const ep of episodes) {
    const list = bySeason.get(ep.seasonNumber) ?? [];
    list.push(ep);
    bySeason.set(ep.seasonNumber, list);
  }
  // Newest season first, specials last.
  const seasons = [...series.seasons].sort((a, b) => {
    if (a.seasonNumber === 0) return 1;
    if (b.seasonNumber === 0) return -1;
    return b.seasonNumber - a.seasonNumber;
  });
  // ?season=N (from the calendar) opens that season; otherwise the newest one with episodes.
  const asked = typeof query.season === "string" && query.season !== "" ? Number(query.season) : NaN;
  const openSeason = Number.isInteger(asked) && bySeason.has(asked) ? asked : seasons.find((s) => s.seasonNumber > 0 && (bySeason.get(s.seasonNumber)?.length ?? 0) > 0)?.seasonNumber;

  const facts = [
    series.year > 0 ? String(series.year) : null,
    series.network,
    series.runtime ? `${series.runtime} min` : null,
    series.certification,
  ].filter(Boolean);

  const missing = Math.max(0, (stats?.episodeCount ?? 0) - (stats?.episodeFileCount ?? 0));

  return (
    <main className="flex-1 pb-4">
      <title>{`${series.title} · Sonarr`}</title>

      <section className="relative isolate">
        <div className="absolute inset-x-0 top-0 -z-10 h-[min(62vw,440px)] overflow-hidden">
          {fanart && <img src={fanart} alt="" aria-hidden="true" className="size-full object-cover object-top opacity-50 dark:opacity-40" />}
          <div className="absolute inset-0 bg-gradient-to-b from-background/10 via-background/60 to-background" />
          <div className="absolute inset-0 bg-gradient-to-r from-background/60 via-transparent to-transparent" />
        </div>

        <div className="mx-auto flex max-w-5xl items-end gap-4 px-safe pt-[min(30vw,180px)] sm:gap-8 sm:px-6 sm:pt-28">
          <Poster
            src={poster.src}
            fallback={poster.fallback}
            title={series.title}
            eager
            className="w-[7.5rem] shrink-0 shadow-[0_20px_40px_-12px_var(--shadow)] sm:w-52"
          />
          <div className="min-w-0 pb-1">
            <StatusBadge status={series.status} className="text-muted" />
            <h1 className="mt-1.5 text-[26px] font-bold leading-[1.1] tracking-tight text-balance sm:text-5xl">{series.title}</h1>
            <p className="mt-2 text-[13px] text-muted sm:text-[15px]">{facts.join(" · ")}</p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-safe sm:px-6">
        {series.genres.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-1.5">
            {series.genres.slice(0, 5).map((g) => (
              <li key={g} className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-muted">
                {g}
              </li>
            ))}
          </ul>
        )}

        <dl className="mt-5 grid grid-cols-3 divide-x divide-line rounded-2xl bg-surface py-3.5 ring-1 ring-line">
          <Stat label="Episodes" value={`${stats?.episodeFileCount ?? 0}/${stats?.episodeCount ?? 0}`} note={missing ? `${missing} missing` : "Complete"} warn={missing > 0} />
          <Stat label="Next airing" value={series.nextAiring ? formatAirDate(series.nextAiring, now) : "None"} note={series.network ?? undefined} />
          <Stat label="On disk" value={formatBytes(stats?.sizeOnDisk ?? 0)} note={`${stats?.seasonCount ?? seasons.length} seasons`} />
        </dl>

        <QualityProfileRow seriesId={series.id} seriesTitle={series.title} currentId={series.qualityProfileId} profiles={profiles} />
        <SeriesFolderRow
          seriesId={series.id}
          seriesTitle={series.title}
          path={series.path}
          rootFolders={rootFolders.map((r) => r.path)}
          episodes={episodes.map((e) => ({ id: e.id, seasonNumber: e.seasonNumber, episodeNumber: e.episodeNumber, title: e.title }))}
        />

        {series.overview && (
          <details className="group mt-6">
            <summary className="cursor-pointer">
              <p className="text-[15px] leading-relaxed text-foreground/85 line-clamp-3 group-open:line-clamp-none">{series.overview}</p>
              <span className="mt-1.5 inline-block text-sm font-medium text-accent hover:underline group-open:hidden">Read more</span>
            </summary>
          </details>
        )}

        <h2 className="mt-10 text-xl font-bold tracking-tight">Seasons</h2>
        <ReleaseSearchProvider>
          <div className="mt-3 space-y-2.5">
            {seasons.map((season) => (
              <SeasonPanel
                key={season.seasonNumber}
                series={series}
                season={season}
                episodes={bySeason.get(season.seasonNumber) ?? []}
                downloading={downloading}
                open={season.seasonNumber === openSeason}
                now={now}
              />
            ))}
          </div>
        </ReleaseSearchProvider>

        <DeleteSeriesButton
          seriesId={series.id}
          seriesTitle={series.title}
          path={series.path}
          fileCount={stats?.episodeFileCount ?? 0}
          sizeOnDisk={stats?.sizeOnDisk ?? 0}
        />
      </div>
    </main>
  );
}

function Stat({ label, value, note, warn = false }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className="min-w-0 px-3 text-center">
      <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1 truncate text-[15px] font-semibold tabular-nums sm:text-lg">{value}</dd>
      {note && <dd className={`mt-0.5 truncate text-[11px] sm:text-xs ${warn ? "text-rose-500" : "text-muted"}`}>{note}</dd>}
    </div>
  );
}

function SeasonPanel({
  series,
  season,
  episodes,
  downloading,
  open,
  now,
}: {
  series: SonarrSeries;
  season: SonarrSeason;
  episodes: SonarrEpisode[];
  downloading: Set<number>;
  open: boolean;
  now: Date;
}) {
  const name = season.seasonNumber === 0 ? "Specials" : `Season ${season.seasonNumber}`;
  const have = season.statistics?.episodeFileCount ?? episodes.filter((e) => e.hasFile).length;
  const total = season.statistics?.episodeCount ?? episodes.filter((e) => e.monitored).length;
  const sorted = [...episodes].sort((a, b) => b.episodeNumber - a.episodeNumber);
  const complete = total > 0 && have >= total;

  return (
    <details id={`season-${season.seasonNumber}`} open={open} className="group scroll-mt-20 overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
      <summary className="flex min-h-16 cursor-pointer items-center gap-4 px-4 py-3 transition-colors hover:bg-surface-2/60 sm:px-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[15px] font-semibold">{name}</span>
            {!season.monitored && (
              <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">Unmonitored</span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-muted">
            {episodes.length} episode{episodes.length === 1 ? "" : "s"}
            {total > 0 && (complete ? " · All downloaded" : ` · ${have} of ${total} downloaded`)}
          </p>
        </div>
        <ProgressBar value={have} total={total} className="hidden w-28 sm:block" />
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted transition-transform duration-200 group-open:rotate-180">
          <ChevronDown className="size-4" />
        </span>
      </summary>
      {sorted.length === 0 ? (
        <p className="border-t border-line px-4 py-4 text-sm text-muted sm:px-5">No episodes listed yet.</p>
      ) : (
        <>
          <div className="flex items-center gap-2 border-t border-line px-4 py-2.5 sm:px-5">
            <p className="min-w-0 flex-1 truncate text-[13px] text-muted">Season packs and single episodes</p>
            <SeasonSearchButton seriesId={series.id} seasonNumber={season.seasonNumber} title={`${series.title} · ${name}`} subtitle="Whole season" />
          </div>
          <ul className="border-t border-line">
            {sorted.map((ep) => (
              <EpisodeRow key={ep.id} series={series} episode={ep} downloading={downloading.has(ep.id)} now={now} />
            ))}
          </ul>
        </>
      )}
    </details>
  );
}

type EpisodeState = "downloaded" | "downloading" | "missing" | "unaired" | "unmonitored";

function episodeState(ep: SonarrEpisode, downloading: boolean, now: Date): EpisodeState {
  if (ep.hasFile) return "downloaded";
  if (downloading) return "downloading";
  if (!ep.airDateUtc || new Date(ep.airDateUtc) > now) return "unaired";
  if (!ep.monitored) return "unmonitored";
  return "missing";
}

const STATE_STYLE: Record<EpisodeState, { label: string; className: string; Icon: typeof CheckIcon }> = {
  downloaded: { label: "Downloaded", className: "text-emerald-600 dark:text-emerald-400", Icon: CheckIcon },
  downloading: { label: "Downloading", className: "text-accent", Icon: DownloadIcon },
  missing: { label: "Missing", className: "text-rose-600 dark:text-rose-400", Icon: AlertIcon },
  unaired: { label: "Unaired", className: "text-sky-600 dark:text-sky-400", Icon: ClockIcon },
  unmonitored: { label: "Unmonitored", className: "text-muted", Icon: MinusIcon },
};

/** Small pill used for an episode's quality and finale tags. */
const BADGE = "inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold leading-4";

const pad2 = (n: number) => String(n).padStart(2, "0");

function EpisodeRow({ series, episode: ep, downloading, now }: { series: SonarrSeries; episode: SonarrEpisode; downloading: boolean; now: Date }) {
  const state = episodeState(ep, downloading, now);
  const code = `S${pad2(ep.seasonNumber)}E${pad2(ep.episodeNumber)}`;
  const { label, className, Icon } = STATE_STYLE[state];
  const finale = ep.finaleType ? `${ep.finaleType[0].toUpperCase()}${ep.finaleType.slice(1)} finale` : null;
  const quality = ep.hasFile ? ep.episodeFile?.quality?.quality?.name : undefined;
  const body = (
    <div className="flex items-center gap-3 py-3 pl-4 pr-2 sm:pl-5 sm:pr-3">
      <span className="w-6 shrink-0 text-center text-[15px] font-semibold tabular-nums text-muted">{ep.episodeNumber}</span>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[15px] font-medium leading-snug group-open/ep:whitespace-normal ${ep.monitored ? "" : "text-muted"}`}>
          {ep.title || "TBA"}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
          <span>{formatAirDate(ep.airDateUtc, now, true)}</span>
          {quality && <span className={`${BADGE} bg-surface-2 text-foreground/75 ring-1 ring-inset ring-line`}>{quality}</span>}
          {finale && <span className={`${BADGE} bg-accent/15 text-accent`}>{finale}</span>}
        </div>
      </div>
      <span className={`flex shrink-0 items-center gap-1 text-xs font-medium ${className}`} title={label}>
        <Icon className="size-4" />
        <span className="hidden sm:inline">{label}</span>
        <span className="sr-only sm:hidden">{label}</span>
      </span>
      <EpisodeSearchButton episodeId={ep.id} title={`${code} · ${ep.title || "TBA"}`} subtitle={series.title} />
    </div>
  );

  if (!ep.overview) return <li className="border-b border-line last:border-0">{body}</li>;
  return (
    <li className="border-b border-line last:border-0">
      <details className="group/ep">
        <summary className="cursor-pointer transition-colors hover:bg-surface-2/50">{body}</summary>
        <p className="pb-4 pl-[3.25rem] pr-4 pt-0.5 text-sm leading-relaxed text-muted sm:pl-14 sm:pr-5">{ep.overview}</p>
      </details>
    </li>
  );
}

function SeriesSkeleton() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-safe sm:px-6" aria-busy="true" aria-label="Loading show">
      <div className="flex items-end gap-4 pt-[min(30vw,180px)] sm:gap-8">
        <div className="aspect-[2/3] w-[7.5rem] shrink-0 animate-pulse rounded-xl bg-surface-2 sm:w-52" />
        <div className="flex-1 space-y-2.5 pb-1">
          <div className="h-3 w-20 animate-pulse rounded bg-surface-2" />
          <div className="h-7 w-3/4 animate-pulse rounded-lg bg-surface-2 sm:h-12" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-surface-2" />
        </div>
      </div>
      <div className="mt-6 h-20 animate-pulse rounded-2xl bg-surface-2" />
      <div className="mt-6 space-y-2">
        <div className="h-4 w-full animate-pulse rounded bg-surface-2" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-surface-2" />
      </div>
      <div className="mt-10 space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface-2" />
        ))}
      </div>
    </main>
  );
}
