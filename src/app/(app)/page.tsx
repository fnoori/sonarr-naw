import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { SeriesBrowser, type SeriesCard } from "@/components/series-browser";
import { SignOutButton } from "@/components/sign-out-button";
import { ErrorPanel } from "@/components/error-panel";
import { formatAirDate } from "@/lib/format";
import { getAllSeries, requireConnection, SonarrError } from "@/lib/sonarr/client";
import { cover } from "@/lib/sonarr/images";

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const conn = await requireConnection();
  const signOut = conn.source === "session" ? <SignOutButton /> : null;

  let cards: SeriesCard[];
  try {
    const series = await getAllSeries(conn);
    const now = new Date();
    const weekAhead = now.getTime() + 7 * 86_400_000;
    cards = series.map((s) => ({
      id: s.id,
      title: s.title,
      sortTitle: s.sortTitle || s.title.toLowerCase(),
      year: s.year,
      network: s.network ?? null,
      status: s.status,
      poster: cover(s.images, "poster", 250),
      episodeFileCount: s.statistics?.episodeFileCount ?? 0,
      episodeCount: s.statistics?.episodeCount ?? 0,
      seasonCount: s.statistics?.seasonCount ?? s.seasons.filter((x) => x.seasonNumber > 0).length,
      nextAiring: s.nextAiring ?? null,
      nextAiringLabel: s.nextAiring ? formatAirDate(s.nextAiring, now) : null,
      airingSoon: Boolean(s.nextAiring && new Date(s.nextAiring).getTime() <= weekAhead),
      added: s.added,
      monitored: s.monitored,
    }));
  } catch (err) {
    if (!(err instanceof SonarrError)) throw err;
    return (
      <>
        <AppHeader>{signOut}</AppHeader>
        <ErrorPanel message={err.message} />
      </>
    );
  }

  return (
    <>
      <AppHeader>{signOut}</AppHeader>
      <SeriesBrowser series={cards} />
    </>
  );
}

function HomeSkeleton() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-[1600px] flex-1" aria-busy="true" aria-label="Loading shows">
        <div className="px-safe pt-6 sm:px-6 sm:pt-8">
          <div className="h-7 w-32 animate-pulse rounded-lg bg-surface-2 sm:h-9" />
          <div className="mt-2.5 h-4 w-56 animate-pulse rounded bg-surface-2" />
        </div>
        <div className="mt-4 border-b border-line px-safe pb-2.5 pt-2 sm:px-6">
          <div className="flex gap-2">
            <div className="h-10 flex-1 animate-pulse rounded-full bg-surface-2 sm:max-w-md" />
            <div className="h-10 w-28 animate-pulse rounded-full bg-surface-2 sm:ml-auto" />
          </div>
          <div className="mt-2.5 flex gap-1.5">
            {[56, 96, 72, 76].map((w) => (
              <div key={w} className="h-8 animate-pulse rounded-full bg-surface-2" style={{ width: w }} />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-x-3 gap-y-6 px-safe pt-5 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] sm:gap-x-5 sm:gap-y-8 sm:px-6">
          {Array.from({ length: 18 }, (_, i) => (
            <div key={i}>
              <div className="aspect-[2/3] animate-pulse rounded-xl bg-surface-2" />
              <div className="mt-2 h-3.5 w-4/5 animate-pulse rounded bg-surface-2" />
              <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-surface-2" />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
