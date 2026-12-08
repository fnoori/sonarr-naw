// Calendar types and date helpers shared by the server and the browser.
// All day math uses the local time zone (the container's TZ on the server, the phone's in the browser).

import type { Cover } from "./sonarr/images";

export type CalendarEpisode = {
  id: number;
  seriesId: number;
  seriesTitle: string;
  network: string | null;
  poster: Cover;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  overview: string | null;
  airDateUtc: string | null;
  runtime: number;
  hasFile: boolean;
  monitored: boolean;
  /** Both the episode and its show are monitored. */
  seriesMonitored: boolean;
  finaleType: string | null;
  /** Set while the episode is in Sonarr's download queue. */
  download: { progress: number; state: string | null } | null;
};

export type CalendarStatus = "downloaded" | "downloading" | "airing" | "missing" | "upcoming" | "unmonitored";

export function statusOf(ep: CalendarEpisode, now: number): CalendarStatus {
  if (ep.hasFile) return "downloaded";
  if (ep.download) return "downloading";
  const air = ep.airDateUtc ? Date.parse(ep.airDateUtc) : NaN;
  if (Number.isNaN(air) || now < air) return "upcoming";
  if (now < air + (ep.runtime || 30) * 60_000) return "airing";
  if (!ep.monitored || !ep.seriesMonitored) return "unmonitored";
  return "missing";
}

export const STATUS_STYLE: Record<CalendarStatus, { label: string; bar: string; text: string; dot: string }> = {
  downloaded: { label: "Downloaded", bar: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400", dot: "bg-emerald-500" },
  downloading: { label: "Downloading", bar: "bg-accent", text: "text-accent", dot: "bg-accent" },
  airing: { label: "Airing now", bar: "bg-amber-500", text: "text-amber-600 dark:text-amber-400", dot: "bg-amber-500" },
  missing: { label: "Missing", bar: "bg-rose-500", text: "text-rose-600 dark:text-rose-400", dot: "bg-rose-500" },
  upcoming: { label: "Upcoming", bar: "bg-sky-500", text: "text-sky-600 dark:text-sky-400", dot: "bg-sky-500" },
  unmonitored: { label: "Unmonitored", bar: "bg-zinc-400 dark:bg-zinc-600", text: "text-muted", dot: "bg-zinc-400 dark:bg-zinc-600" },
};

export function badgeOf(ep: CalendarEpisode): string | null {
  if (ep.finaleType === "series") return "Series finale";
  if (ep.finaleType === "season") return "Season finale";
  if (ep.finaleType === "midseason") return "Midseason finale";
  if (ep.episodeNumber === 1 && ep.seasonNumber > 0) return ep.seasonNumber === 1 ? "Series premiere" : "Season premiere";
  return null;
}

export function code(ep: Pick<CalendarEpisode, "seasonNumber" | "episodeNumber">) {
  return `S${String(ep.seasonNumber).padStart(2, "0")}E${String(ep.episodeNumber).padStart(2, "0")}`;
}

// ---- Dates ----------------------------------------------------------------

/** "2026-12-03" for the local day of d. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local midnight of a "2026-12-03" key, or null if it isn't one. */
export function parseDay(key: string | null | undefined): Date | null {
  const m = key ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(key) : null;
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

/** Weeks start on Sunday. */
export function startOfWeek(d: Date): Date {
  return addDays(startOfDay(d), -d.getDay());
}

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** Sunday keys of every week touching [from, to). */
export function weeksBetween(from: Date, to: Date): string[] {
  const keys: string[] = [];
  for (let w = startOfWeek(from); w < to; w = addDays(w, 7)) keys.push(dayKey(w));
  return keys;
}

/** How many weeks one request loads, and how far back Agenda starts. */
export const AGENDA_PAST_DAYS = 7;
export const AGENDA_CHUNK_WEEKS = 2;
/** Largest range the API route accepts, so a bad URL can't ask Sonarr for years of episodes. */
export const MAX_RANGE_DAYS = 120;

// ---- View state (kept in the URL) -------------------------------------------

export type CalendarViewName = "agenda" | "week" | "month";
export type StatusFilter = "all" | "missing" | "downloaded" | "upcoming";

export type CalendarState = {
  view: CalendarViewName;
  /** Selected day as a dayKey. Week and month views show the period around it. */
  date: string;
  status: StatusFilter;
  monitoredOnly: boolean;
  keyOnly: boolean;
  hideSpecials: boolean;
  shows: number[];
};

const VIEWS: CalendarViewName[] = ["week", "month", "agenda"];
const STATUSES: StatusFilter[] = ["all", "missing", "downloaded", "upcoming"];

type Query = Record<string, string | string[] | undefined>;
const one = (q: Query, k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);

export function parseState(q: Query, today: Date): CalendarState {
  const view = one(q, "view");
  const status = one(q, "status");
  const date = parseDay(one(q, "date"));
  return {
    view: VIEWS.includes(view as CalendarViewName) ? (view as CalendarViewName) : "week",
    date: dayKey(date ?? today),
    status: STATUSES.includes(status as StatusFilter) ? (status as StatusFilter) : "all",
    monitoredOnly: one(q, "unmonitored") !== "1",
    keyOnly: one(q, "key") === "1",
    hideSpecials: one(q, "specials") === "0",
    shows: (one(q, "shows") ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 50),
  };
}

export function toSearch(s: CalendarState, today: Date): string {
  const p = new URLSearchParams();
  if (s.view !== "week") p.set("view", s.view);
  if (s.view !== "agenda" && s.date !== dayKey(today)) p.set("date", s.date);
  if (s.status !== "all") p.set("status", s.status);
  if (!s.monitoredOnly) p.set("unmonitored", "1");
  if (s.keyOnly) p.set("key", "1");
  if (s.hideSpecials) p.set("specials", "0");
  if (s.shows.length) p.set("shows", s.shows.join(","));
  const str = p.toString();
  return str ? `?${str}` : "";
}

/** The 5 or 6 Sunday-first weeks a month grid shows. */
export function monthGrid(anchor: Date): { from: Date; to: Date } {
  const first = startOfMonth(anchor);
  const from = startOfWeek(first);
  const last = addDays(addMonths(first, 1), -1);
  const to = addDays(startOfWeek(last), 7);
  return { from, to };
}

/** Days a view shows, as [from, to). Agenda's end grows as you scroll. */
export function rangeFor(s: CalendarState, today: Date, agendaWeeks = AGENDA_CHUNK_WEEKS + 1): { from: Date; to: Date } {
  const anchor = parseDay(s.date) ?? today;
  if (s.view === "week") {
    const from = startOfWeek(anchor);
    return { from, to: addDays(from, 7) };
  }
  if (s.view === "month") return monthGrid(anchor);
  return { from: addDays(today, -AGENDA_PAST_DAYS), to: addDays(startOfWeek(today), 7 * agendaWeeks) };
}

/** Week and month views also load the neighbouring period so swiping feels instant. */
export function prefetchDays(view: CalendarViewName): number {
  return view === "agenda" ? 0 : view === "week" ? 7 : 14;
}
