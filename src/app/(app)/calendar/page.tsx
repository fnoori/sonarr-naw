import type { Metadata } from "next";
import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { CalendarView } from "@/components/calendar/calendar-view";
import { ErrorPanel } from "@/components/error-panel";
import { SignOutButton } from "@/components/sign-out-button";
import { addDays, parseDay, parseState, prefetchDays, rangeFor, startOfDay, weeksBetween } from "@/lib/calendar";
import { loadCalendar } from "@/lib/calendar-server";
import { getAllSeries, requireConnection, SonarrError } from "@/lib/sonarr/client";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <>
      <Suspense fallback={<CalendarSkeleton />}>
        <Calendar searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Calendar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const conn = await requireConnection();
  const now = new Date();
  const today = startOfDay(now);
  // Week view unless the URL names another one.
  const state = parseState(query, today);

  // Load the same weeks the browser will ask for, so it starts with everything it needs.
  const { from, to } = rangeFor(state, today);
  const pad = prefetchDays(state.view);
  const weeks = weeksBetween(addDays(from, -pad), addDays(to, pad));
  const start = parseDay(weeks[0])!;
  const end = addDays(parseDay(weeks[weeks.length - 1])!, 7);

  let episodes;
  let shows;
  try {
    const [eps, series] = await Promise.all([loadCalendar(conn, start, end), getAllSeries(conn)]);
    episodes = eps;
    shows = series
      .map((s) => ({ id: s.id, title: s.title, sort: s.sortTitle || s.title.toLowerCase() }))
      .sort((a, b) => a.sort.localeCompare(b.sort))
      .map(({ id, title }) => ({ id, title }));
  } catch (err) {
    if (err instanceof SonarrError) {
      return (
        <>
          <AppHeader />
          <ErrorPanel message={err.message} />
        </>
      );
    }
    throw err;
  }

  const header = <AppHeader>{conn.source === "session" ? <SignOutButton /> : null}</AppHeader>;
  return (
    <>
      {header}
      <CalendarView initial={{ episodes, weeks }} initialState={state} initialNow={now.getTime()} shows={shows} />
    </>
  );
}

function CalendarSkeleton() {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-[1600px] flex-1" aria-busy="true" aria-label="Loading calendar">
        <div className="px-safe pt-6 sm:px-6 sm:pt-8">
          <div className="h-7 w-36 animate-pulse rounded-lg bg-surface-2 sm:h-9" />
          <div className="mt-2.5 h-4 w-56 animate-pulse rounded bg-surface-2" />
        </div>
        <div className="mt-4 border-b border-line px-safe pb-2.5 pt-2 sm:px-6">
          <div className="flex gap-2">
            <div className="h-10 flex-1 animate-pulse rounded-full bg-surface-2 sm:max-w-xs" />
            <div className="h-10 w-20 animate-pulse rounded-full bg-surface-2 sm:ml-auto" />
          </div>
          <div className="mt-2.5 flex gap-1.5">
            {[44, 84, 70, 96, 140].map((w) => (
              <div key={w} className="h-8 animate-pulse rounded-full bg-surface-2" style={{ width: w }} />
            ))}
          </div>
        </div>
        <div className="mx-auto max-w-3xl space-y-3 px-safe pt-6 sm:px-6">
          {[3, 2, 1].map((n, i) => (
            <div key={i}>
              <div className="mb-2.5 h-5 w-40 animate-pulse rounded bg-surface-2" />
              <div className="space-y-px overflow-hidden rounded-2xl ring-1 ring-line">
                {Array.from({ length: n }, (_, j) => (
                  <div key={j} className="flex gap-3 bg-surface p-3">
                    <div className="h-[66px] w-11 animate-pulse rounded-lg bg-surface-2" />
                    <div className="flex-1 space-y-2 pt-1">
                      <div className="h-3 w-24 animate-pulse rounded bg-surface-2" />
                      <div className="h-4 w-2/3 animate-pulse rounded bg-surface-2" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-surface-2" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
