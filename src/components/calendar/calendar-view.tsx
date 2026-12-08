"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  addDays,
  AGENDA_CHUNK_WEEKS,
  badgeOf,
  dayKey,
  parseDay,
  prefetchDays,
  rangeFor,
  startOfDay,
  statusOf,
  toSearch,
  weeksBetween,
  type CalendarEpisode,
  type CalendarState,
  type CalendarViewName,
  type StatusFilter,
} from "@/lib/calendar";
import { CheckIcon, ChevronDown } from "../icons";
import { ShowsSheet, type ShowOption } from "./shows-sheet";
import { useCalendarData, useNow } from "./use-calendar-data";
import { AgendaView, MonthView, Spinner, WeekView } from "./views";

const VIEWS: { id: CalendarViewName; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "agenda", label: "Agenda" },
];

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "missing", label: "Missing" },
  { id: "downloaded", label: "Downloaded" },
];

/** Agenda keeps loading on scroll up to this many weeks ahead, then asks. */
const AGENDA_AUTO_WEEKS = 12;

export function CalendarView({
  initial,
  initialState,
  initialNow,
  shows,
}: {
  initial: { episodes: CalendarEpisode[]; weeks: string[] };
  initialState: CalendarState;
  initialNow: number;
  shows: ShowOption[];
}) {
  const now = useNow(initialNow);
  const today = useMemo(() => startOfDay(new Date(now)), [now]);
  const [state, setState] = useState(initialState);
  const [agendaFrom, setAgendaFrom] = useState(() => rangeFor(initialState, startOfDay(new Date(initialNow))).from);
  const [agendaWeeks, setAgendaWeeks] = useState(AGENDA_CHUNK_WEEKS + 1);
  const [jump, setJump] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const update = useCallback((patch: Partial<CalendarState>) => setState((s) => ({ ...s, ...patch })), []);

  const selected = parseDay(state.date) ?? today;
  const range = state.view === "agenda" ? { from: agendaFrom, to: rangeFor(state, today, agendaWeeks).to } : rangeFor(state, today);
  const pad = prefetchDays(state.view);
  const want = weeksBetween(addDays(range.from, -pad), addDays(range.to, pad));
  const { episodes, loadedWeeks, loading, error, retry } = useCalendarData(initial, want);
  const rangeLoaded = weeksBetween(range.from, range.to).every((w) => loadedWeeks.has(w));

  // Keep the URL in step so a view can be bookmarked or added to the home screen.
  useEffect(() => {
    const url = `${window.location.pathname}${toSearch(state, today)}`;
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", url);
  }, [state, today]);

  // The toolbar's height, so day headings can stick right below it (desktop only; on
  // phones the toolbar scrolls away and headings stick under the status bar).
  const bar = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const set = () => root.current?.style.setProperty("--cal-bar", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEpisode[]>();
    const list = [...episodes.values()]
      .filter((ep) => {
        if (state.monitoredOnly && (!ep.monitored || !ep.seriesMonitored)) return false;
        if (state.hideSpecials && ep.seasonNumber === 0) return false;
        if (state.keyOnly && !badgeOf(ep)) return false;
        if (state.shows.length && !state.shows.includes(ep.seriesId)) return false;
        if (state.status !== "all") {
          const s = statusOf(ep, now);
          if (state.status === "missing" && s !== "missing") return false;
          if (state.status === "downloaded" && s !== "downloaded") return false;
          if (state.status === "upcoming" && s !== "upcoming" && s !== "airing") return false;
        }
        return true;
      })
      .sort((a, b) => (a.airDateUtc ?? "").localeCompare(b.airDateUtc ?? "") || a.seriesTitle.localeCompare(b.seriesTitle) || a.episodeNumber - b.episodeNumber);
    for (const ep of list) {
      if (!ep.airDateUtc) continue;
      const key = dayKey(new Date(ep.airDateUtc));
      const day = map.get(key);
      if (day) day.push(ep);
      else map.set(key, [ep]);
    }
    return map;
  }, [episodes, state.monitoredOnly, state.hideSpecials, state.keyOnly, state.shows, state.status, now]);

  const goToday = () => {
    update({ date: dayKey(today) });
    if (state.view === "agenda") setJump((j) => j + 1);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const onLater = useCallback(() => setAgendaWeeks((w) => w + AGENDA_CHUNK_WEEKS), []);
  const filtersActive = state.status !== "all" || state.keyOnly || state.hideSpecials || !state.monitoredOnly || state.shows.length > 0;
  const showsLabel = state.shows.length === 0 ? "All shows" : state.shows.length === 1 ? (shows.find((s) => s.id === state.shows[0])?.title ?? "1 show") : `${state.shows.length} shows`;

  return (
    <main ref={root} className="mx-auto w-full max-w-[1600px] flex-1 pb-4 [--cal-top:env(safe-area-inset-top)] [--cal-bar-pin:0px] md:[--cal-top:0px] md:[--cal-bar-pin:var(--cal-bar,0px)]">
      <div className="px-safe pt-6 sm:px-6 sm:pt-8">
        <h1 className="text-[28px] font-bold leading-none tracking-tight sm:text-4xl">Calendar</h1>
        <p className="mt-2 text-sm text-muted">What&apos;s airing, and what has arrived</p>
      </div>

      <div ref={bar} className="relative z-20 mt-4 md:sticky md:top-[var(--cal-top)] border-b border-line bg-background/85 backdrop-blur-xl backdrop-saturate-150">
        <div className="flex items-center gap-2 px-safe pt-2 sm:px-6">
          <div className="grid h-10 min-w-0 flex-1 grid-cols-3 rounded-full bg-surface-2 p-1 sm:max-w-xs" role="tablist" aria-label="Calendar view">
            {VIEWS.map((v) => {
              const active = state.view === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => update({ view: v.id })}
                  className={`rounded-full text-[13px] font-semibold transition-colors ${active ? "bg-surface text-foreground shadow-[0_1px_3px_var(--shadow)]" : "text-muted hover:text-foreground"}`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
          {loading && (
            <span className="hidden sm:flex">
              <Spinner />
            </span>
          )}
          <button type="button" onClick={goToday} className="tap h-10 shrink-0 rounded-full bg-surface-2 px-4 text-sm font-semibold hover:bg-line sm:ml-auto">
            Today
          </button>
        </div>

        <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto px-safe py-2.5 sm:px-6" role="group" aria-label="Filter episodes">
          {STATUS_FILTERS.map((f) => {
            const active = state.status === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => update({ status: f.id })}
                aria-pressed={active}
                className={`tap flex h-8 shrink-0 items-center rounded-full px-3.5 text-[13px] font-medium ${active ? "bg-foreground text-background" : "text-muted hover:bg-surface-2 hover:text-foreground"}`}
              >
                {f.label}
              </button>
            );
          })}
          <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
          <Toggle on={state.keyOnly} onClick={() => update({ keyOnly: !state.keyOnly })}>
            Premieres &amp; finales
          </Toggle>
          <Toggle on={state.hideSpecials} onClick={() => update({ hideSpecials: !state.hideSpecials })}>
            Hide specials
          </Toggle>
          <Toggle on={state.monitoredOnly} onClick={() => update({ monitoredOnly: !state.monitoredOnly })}>
            Monitored only
          </Toggle>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className={`tap flex h-8 max-w-48 shrink-0 items-center gap-1 rounded-full pl-3.5 pr-2.5 text-[13px] font-medium ring-1 ring-inset ${state.shows.length ? "bg-accent/12 text-accent ring-accent/30" : "text-muted ring-line hover:text-foreground"}`}
          >
            <span className="truncate">{showsLabel}</span>
            <ChevronDown className="size-4 shrink-0" />
          </button>
        </div>
      </div>

      <div className="mx-auto px-safe pt-4 sm:px-6" style={{ maxWidth: state.view === "agenda" ? "48rem" : undefined }}>
        {error && (
          <div className="mb-4 flex items-center gap-3 rounded-2xl bg-rose-500/10 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-500/20 dark:text-rose-300">
            <p className="min-w-0 flex-1">{error}</p>
            <button type="button" onClick={retry} className="shrink-0 rounded-full bg-rose-500/15 px-3 py-1.5 font-semibold">
              Retry
            </button>
          </div>
        )}

        {state.view === "agenda" && (
          <AgendaView
            byDay={byDay}
            now={now}
            today={today}
            from={agendaFrom}
            to={range.to}
            loading={loading || !rangeLoaded}
            autoLoad={agendaWeeks < AGENDA_AUTO_WEEKS && !error}
            onEarlier={() => setAgendaFrom((f) => addDays(f, -7 * AGENDA_CHUNK_WEEKS))}
            onLater={onLater}
            jumpToToday={jump}
          />
        )}
        {state.view === "week" && <WeekView byDay={byDay} now={now} today={today} selected={selected} onSelect={(d) => update({ date: dayKey(d) })} />}
        {state.view === "month" && <MonthView byDay={byDay} now={now} today={today} selected={selected} onSelect={(d) => update({ date: dayKey(d) })} />}

        {filtersActive && byDay.size === 0 && rangeLoaded && state.view !== "agenda" && (
          <p className="py-6 text-center text-sm text-muted">No episodes match these filters in this period.</p>
        )}
      </div>

      <ShowsSheet open={sheetOpen} shows={shows} selected={state.shows} onChange={(ids) => update({ shows: ids })} onClose={() => setSheetOpen(false)} />
    </main>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`tap flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-medium ring-1 ring-inset ${on ? "bg-accent/12 text-accent ring-accent/30" : "text-muted ring-line hover:text-foreground"}`}
    >
      {on && <CheckIcon className="size-3.5" />}
      {children}
    </button>
  );
}
