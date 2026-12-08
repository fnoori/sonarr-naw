"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { addDays, code, dayKey, monthGrid, startOfWeek, statusOf, STATUS_STYLE, type CalendarEpisode } from "@/lib/calendar";
import { ChevronLeft, ChevronRight } from "../icons";
import { airTime, DayList, episodeHref } from "./episode-row";

export type ViewProps = {
  byDay: Map<string, CalendarEpisode[]>;
  now: number;
  today: Date;
  selected: Date;
  onSelect: (day: Date) => void;
};

const weekdayFmt = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const shortDayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const longDayFmt = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });
const monthFmt = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });
const narrowDayFmt = new Intl.DateTimeFormat("en-US", { weekday: "narrow" });
const shortWeekdayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short" });

/** Sticky offset: below the app header and the calendar toolbar (which sets --cal-bar). */
const STICKY_TOP = "top-[calc(var(--cal-top,0px)+var(--cal-bar-pin,0px))]";
const SCROLL_MARGIN = "scroll-mt-[calc(var(--cal-top,0px)+var(--cal-bar-pin,0px)+0.5rem)]";

function relativeName(day: Date, today: Date): string | null {
  const diff = Math.round((day.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return null;
}

function countLabel(n: number) {
  return `${n} ${n === 1 ? "episode" : "episodes"}`;
}

/** Left/right swipes on touch screens move to the previous or next period. */
function useSwipe(onPrev: () => void, onNext: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dx = e.changedTouches[0].clientX - s.x;
      const dy = e.changedTouches[0].clientY - s.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? onNext : onPrev)();
    },
  };
}

function PeriodHeader({ label, onPrev, onNext, prevLabel, nextLabel }: { label: string; onPrev: () => void; onNext: () => void; prevLabel: string; nextLabel: string }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-3">
      <h2 className="text-lg font-bold tracking-tight sm:text-xl" aria-live="polite">
        {label}
      </h2>
      <div className="flex items-center gap-1">
        <button type="button" onClick={onPrev} aria-label={prevLabel} className="tap flex size-10 items-center justify-center rounded-full bg-surface-2 text-foreground/80 hover:bg-line">
          <ChevronLeft className="size-5" />
        </button>
        <button type="button" onClick={onNext} aria-label={nextLabel} className="tap flex size-10 items-center justify-center rounded-full bg-surface-2 text-foreground/80 hover:bg-line">
          <ChevronRight className="size-5" />
        </button>
      </div>
    </div>
  );
}

function DayHeading({ day, today, count, sticky = false, children }: { day: Date; today: Date; count: number; sticky?: boolean; children?: ReactNode }) {
  const rel = relativeName(day, today);
  const isToday = rel === "Today";
  return (
    <div className={`flex items-baseline gap-2 py-2.5 ${sticky ? `sticky ${STICKY_TOP} z-10 -mx-4 bg-background/90 px-4 backdrop-blur-xl backdrop-saturate-150 sm:-mx-6 sm:px-6` : ""}`}>
      <h3 className={`text-[17px] font-bold tracking-tight ${isToday ? "text-accent" : ""}`}>{rel ?? weekdayFmt.format(day)}</h3>
      <span className="text-sm text-muted">{rel ? longDayFmt.format(day) : shortDayFmt.format(day)}</span>
      <span className="ml-auto text-xs tabular-nums text-muted">{count ? countLabel(count) : ""}</span>
      {children}
    </div>
  );
}

// ---- Agenda -------------------------------------------------------------------

export function AgendaView({
  byDay,
  now,
  today,
  from,
  to,
  loading,
  autoLoad,
  onEarlier,
  onLater,
  jumpToToday,
}: Omit<ViewProps, "selected" | "onSelect"> & {
  from: Date;
  to: Date;
  loading: boolean;
  autoLoad: boolean;
  onEarlier: () => void;
  onLater: () => void;
  /** Changes whenever the view should scroll to today. */
  jumpToToday: number;
}) {
  const todayRef = useRef<HTMLElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const todayKey = dayKey(today);

  const days: { day: Date; key: string; episodes: CalendarEpisode[] }[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) {
    const key = dayKey(d);
    const episodes = byDay.get(key) ?? [];
    if (episodes.length || key === todayKey) days.push({ day: d, key, episodes });
  }
  const anyBeforeToday = days[0]?.key !== todayKey;

  useEffect(() => {
    // The page opens at the top; only jump down to today when Today is pressed.
    if (jumpToToday > 0 && anyBeforeToday) todayRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    // Not every time more days load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpToToday]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !autoLoad || loading) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && onLater(), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [autoLoad, loading, onLater]);

  return (
    <div>
      <div className="flex justify-center pb-2">
        <button type="button" onClick={onEarlier} className="tap rounded-full px-4 py-2 text-sm font-medium text-accent hover:bg-surface-2">
          Show earlier
        </button>
      </div>
      {days.map(({ day, key, episodes }) => (
        <section key={key} ref={key === todayKey ? todayRef : undefined} className={`pb-3 ${SCROLL_MARGIN}`} aria-label={longDayFmt.format(day)}>
          <DayHeading day={day} today={today} count={episodes.length} sticky />
          <DayList episodes={episodes} now={now} empty="Nothing airing today" />
        </section>
      ))}
      <div ref={sentinel} className="flex flex-col items-center gap-2 py-8 text-center">
        {loading ? (
          <Spinner />
        ) : autoLoad ? null : (
          <>
            <p className="text-sm text-muted">Nothing else scheduled through {shortDayFmt.format(addDays(to, -1))}.</p>
            <button type="button" onClick={onLater} className="tap rounded-full px-4 py-2 text-sm font-medium text-accent hover:bg-surface-2">
              Look further ahead
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function Spinner() {
  return <span className="size-5 animate-spin rounded-full border-2 border-line border-t-accent" role="status" aria-label="Loading" />;
}

// ---- Week ---------------------------------------------------------------------

export function WeekView({ byDay, now, today, selected, onSelect }: ViewProps) {
  const from = startOfWeek(selected);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const shift = (n: number) => onSelect(addDays(selected, n));
  const swipe = useSwipe(() => shift(-7), () => shift(7));
  const last = days[6];
  const sameYear = from.getFullYear() === today.getFullYear() && last.getFullYear() === today.getFullYear();
  const label = `${shortDayFmt.format(from)} – ${shortDayFmt.format(last)}${sameYear ? "" : `, ${last.getFullYear()}`}`;
  const selectedKey = dayKey(selected);
  const todayKey = dayKey(today);

  return (
    <div>
      <PeriodHeader label={label} onPrev={() => shift(-7)} onNext={() => shift(7)} prevLabel="Previous week" nextLabel="Next week" />

      {/* Phone and tablet: a strip of days, then the chosen day's episodes. */}
      <div className="lg:hidden">
        <div className="grid grid-cols-7 gap-1 rounded-2xl bg-surface p-1.5 ring-1 ring-line" {...swipe}>
          {days.map((d) => {
            const key = dayKey(d);
            const eps = byDay.get(key) ?? [];
            const active = key === selectedKey;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelect(d)}
                aria-pressed={active}
                aria-label={`${longDayFmt.format(d)}, ${countLabel(eps.length)}`}
                className={`tap flex flex-col items-center gap-1 rounded-xl py-2 ${active ? "bg-foreground text-background" : "hover:bg-surface-2"}`}
              >
                <span className={`text-[11px] font-medium uppercase ${active ? "opacity-70" : "text-muted"}`}>{narrowDayFmt.format(d)}</span>
                <span className={`text-[17px] font-semibold tabular-nums leading-none ${!active && key === todayKey ? "text-accent" : ""}`}>{d.getDate()}</span>
                <Dots episodes={eps} now={now} />
              </button>
            );
          })}
        </div>
        <div className="mt-2">
          <DayHeading day={selected} today={today} count={byDay.get(selectedKey)?.length ?? 0} />
          <DayList episodes={byDay.get(selectedKey) ?? []} now={now} />
        </div>
      </div>

      {/* Desktop: seven columns. */}
      <div className="hidden grid-cols-7 gap-2 lg:grid">
        {days.map((d) => {
          const key = dayKey(d);
          const eps = byDay.get(key) ?? [];
          const isToday = key === todayKey;
          return (
            <div key={key} className={`flex min-h-64 flex-col rounded-2xl p-2 ring-1 ${isToday ? "bg-accent/[0.06] ring-accent/40" : "bg-surface ring-line"}`}>
              <div className="flex items-baseline gap-1.5 px-1 pb-2">
                <span className="text-xs font-medium uppercase text-muted">{shortWeekdayFmt.format(d)}</span>
                <span className={`text-lg font-semibold tabular-nums ${isToday ? "text-accent" : ""}`}>{d.getDate()}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {eps.map((ep) => (
                  <EpisodeChip key={ep.id} episode={ep} now={now} detailed />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Dots({ episodes, now, max = 3 }: { episodes: CalendarEpisode[]; now: number; max?: number }) {
  return (
    <span className="flex h-1.5 items-center gap-0.5" aria-hidden="true">
      {episodes.slice(0, max).map((ep) => (
        <span key={ep.id} className={`size-1.5 rounded-full ${STATUS_STYLE[statusOf(ep, now)].dot}`} />
      ))}
      {episodes.length > max && <span className="ml-px text-[9px] font-semibold leading-none opacity-70">+</span>}
    </span>
  );
}

function EpisodeChip({ episode: ep, now, detailed = false }: { episode: CalendarEpisode; now: number; detailed?: boolean }) {
  const status = statusOf(ep, now);
  const style = STATUS_STYLE[status];
  return (
    <Link
      href={episodeHref(ep)}
      title={`${ep.seriesTitle} ${code(ep)} · ${ep.title} · ${style.label}`}
      className={`tap flex min-w-0 items-stretch gap-2 rounded-lg bg-surface-2/70 py-1.5 pl-1.5 pr-2 hover:bg-surface-2 ${status === "unmonitored" ? "opacity-60" : ""}`}
    >
      <span className={`w-[3px] shrink-0 rounded-full ${style.bar}`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] tabular-nums text-muted">{airTime(ep)}</span>
        <span className="block truncate text-[13px] font-semibold leading-tight">{ep.seriesTitle}</span>
        {detailed && <span className="block truncate text-xs text-muted tabular-nums">{code(ep)}</span>}
      </span>
    </Link>
  );
}

// ---- Month --------------------------------------------------------------------

export function MonthView({ byDay, now, today, selected, onSelect }: ViewProps) {
  const { from, to } = monthGrid(selected);
  const month = selected.getMonth();
  const shiftMonth = (n: number) => {
    const target = new Date(selected.getFullYear(), selected.getMonth() + n, 1);
    // Land on today when moving into the current month, otherwise the 1st.
    onSelect(target.getFullYear() === today.getFullYear() && target.getMonth() === today.getMonth() ? today : target);
  };
  const swipe = useSwipe(() => shiftMonth(-1), () => shiftMonth(1));
  const days: Date[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) days.push(d);
  const selectedKey = dayKey(selected);
  const todayKey = dayKey(today);
  const selectedEps = byDay.get(selectedKey) ?? [];

  return (
    <div>
      <PeriodHeader label={monthFmt.format(selected)} onPrev={() => shiftMonth(-1)} onNext={() => shiftMonth(1)} prevLabel="Previous month" nextLabel="Next month" />

      <div className="overflow-hidden rounded-2xl bg-surface ring-1 ring-line" {...swipe}>
        <div className="grid grid-cols-7 border-b border-line">
          {days.slice(0, 7).map((d) => (
            <span key={d.getDay()} className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">
              <span className="lg:hidden">{narrowDayFmt.format(d)}</span>
              <span className="hidden lg:inline">{shortWeekdayFmt.format(d)}</span>
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d, i) => {
            const key = dayKey(d);
            const eps = byDay.get(key) ?? [];
            const inMonth = d.getMonth() === month;
            const active = key === selectedKey;
            const isToday = key === todayKey;
            return (
              <div
                key={key}
                className={`relative flex min-h-14 flex-col border-line lg:min-h-32 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${inMonth ? "" : "bg-surface-2/40"} ${active ? "bg-accent/[0.07]" : ""}`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(d)}
                  aria-pressed={active}
                  aria-label={`${longDayFmt.format(d)}, ${countLabel(eps.length)}`}
                  className="absolute inset-0 rounded-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                />
                <div className="pointer-events-none relative flex flex-col items-center gap-1 pt-1.5 lg:items-start lg:px-2">
                  <span
                    className={`flex size-7 items-center justify-center rounded-full text-sm tabular-nums ${
                      active ? "bg-foreground font-semibold text-background" : isToday ? "font-semibold text-accent" : inMonth ? "" : "text-muted/70"
                    }`}
                  >
                    {d.getDate()}
                  </span>
                  <span className="lg:hidden">
                    <Dots episodes={eps} now={now} />
                  </span>
                </div>
                <div className="relative hidden flex-col gap-1 p-1.5 pt-1 lg:flex">
                  {eps.slice(0, 3).map((ep) => (
                    <EpisodeChip key={ep.id} episode={ep} now={now} />
                  ))}
                  {eps.length > 3 && (
                    <button type="button" onClick={() => onSelect(d)} className="rounded-md px-1.5 py-0.5 text-left text-xs font-medium text-accent hover:bg-surface-2">
                      +{eps.length - 3} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3">
        <DayHeading day={selected} today={today} count={selectedEps.length} />
        <DayList episodes={selectedEps} now={now} />
      </div>
    </div>
  );
}
