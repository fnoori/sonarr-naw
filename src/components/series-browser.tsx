"use client";

import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { setMonitored } from "@/app/(app)/actions";
import type { Cover } from "@/lib/sonarr/images";
import type { SeriesStatus } from "@/lib/sonarr/types";
import { ArrowUpIcon, BookmarkIcon, BookmarkOffIcon, CheckCircleIcon, CheckIcon, ChevronDown, PlusIcon, SearchIcon, SortIcon, XIcon } from "./icons";
import { Poster } from "./poster";

export type SeriesCard = {
  id: number;
  title: string;
  sortTitle: string;
  year: number;
  network: string | null;
  status: SeriesStatus;
  poster: Cover;
  episodeFileCount: number;
  episodeCount: number;
  seasonCount: number;
  nextAiring: string | null;
  nextAiringLabel: string | null;
  airingSoon: boolean;
  added: string;
  monitored: boolean;
};

type Filter = "all" | "continuing" | "ended" | "missing";
type Sort = "title" | "next" | "added";
type Dir = "asc" | "desc";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "continuing", label: "Continuing" },
  { id: "ended", label: "Ended" },
  { id: "missing", label: "Missing" },
];

/** Each sort starts in its most natural direction; the arrow button flips it. */
const SORTS: { id: Sort; label: string; dir: Dir; asc: string; desc: string }[] = [
  { id: "title", label: "Title", dir: "asc", asc: "A to Z", desc: "Z to A" },
  { id: "next", label: "Next airing", dir: "asc", asc: "Soonest first", desc: "Latest first" },
  { id: "added", label: "Date added", dir: "desc", asc: "Oldest first", desc: "Newest first" },
];

type SortPrefs = { sort: Sort; dir: Dir };
const SORT_PREFS_KEY = "sonarr-naw:library-sort";
const DEFAULT_SORT: SortPrefs = { sort: "title", dir: "asc" };

/** The saved sort, or null when nothing valid is stored. */
function loadSortPrefs(): SortPrefs | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SORT_PREFS_KEY) ?? "null") as { sort?: unknown; dir?: unknown } | null;
    const def = SORTS.find((s) => s.id === raw?.sort);
    if (!def) return null;
    return { sort: def.id, dir: raw?.dir === "asc" || raw?.dir === "desc" ? raw.dir : def.dir };
  } catch {
    return null;
  }
}

// A tiny store over localStorage so the server renders the default sort and the
// client switches to the saved one during hydration, without a mismatch.
let sortPrefs: SortPrefs | null | undefined; // undefined = not read yet
const sortListeners = new Set<() => void>();

const sortStore = {
  get: (): SortPrefs | null => (sortPrefs === undefined ? (sortPrefs = loadSortPrefs()) : sortPrefs),
  getServer: (): SortPrefs | null => null,
  set(next: SortPrefs) {
    sortPrefs = next;
    try {
      localStorage.setItem(SORT_PREFS_KEY, JSON.stringify(next));
    } catch {
      // Private mode or storage blocked: the choice lasts until the page reloads.
    }
    sortListeners.forEach((l) => l());
  },
  subscribe(listener: () => void) {
    // Another tab changed it: re-read.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SORT_PREFS_KEY) return;
      sortPrefs = undefined;
      listener();
    };
    sortListeners.add(listener);
    window.addEventListener("storage", onStorage);
    return () => {
      sortListeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  },
};

function normalize(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const isAiring = (s: SeriesCard) => s.status === "continuing" || s.status === "upcoming";
const missingCount = (s: SeriesCard) => Math.max(0, s.episodeCount - s.episodeFileCount);

export function SeriesBrowser({ series: initialSeries }: { series: SeriesCard[] }) {
  // Monitored changes made here, shown right away while Sonarr catches up.
  const [overrides, setOverrides] = useState<ReadonlyMap<number, boolean>>(new Map());
  const series = useMemo(
    () => initialSeries.map((s) => (overrides.has(s.id) ? { ...s, monitored: overrides.get(s.id)! } : s)),
    [initialSeries, overrides],
  );
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [pending, startTransition] = useTransition();
  const [toast, setToast] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // Sort and direction are remembered in this browser (Sonarr has no API for it).
  const { sort, dir } = useSyncExternalStore(sortStore.subscribe, sortStore.get, sortStore.getServer) ?? DEFAULT_SORT;
  const deferredQuery = useDeferredValue(query);

  const counts = useMemo(
    () => ({
      all: series.length,
      continuing: series.filter(isAiring).length,
      ended: series.filter((s) => s.status === "ended").length,
      missing: series.filter((s) => missingCount(s) > 0).length,
    }),
    [series],
  );
  const airingThisWeek = useMemo(() => series.filter((s) => s.airingSoon).length, [series]);

  const visible = useMemo(() => {
    const q = normalize(deferredQuery.trim());
    const list = series.filter((s) => {
      if (filter === "continuing" && !isAiring(s)) return false;
      if (filter === "ended" && s.status !== "ended") return false;
      if (filter === "missing" && missingCount(s) === 0) return false;
      if (q && !normalize(s.title).includes(q) && !normalize(s.network ?? "").includes(q)) return false;
      return true;
    });
    const sign = dir === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      if (sort === "next") {
        // Shows with nothing scheduled stay at the bottom in either direction.
        if (a.nextAiring && b.nextAiring) return sign * a.nextAiring.localeCompare(b.nextAiring);
        if (a.nextAiring) return -1;
        if (b.nextAiring) return 1;
        return a.sortTitle.localeCompare(b.sortTitle);
      }
      if (sort === "added") return sign * a.added.localeCompare(b.added);
      return sign * a.sortTitle.localeCompare(b.sortTitle);
    });
  }, [series, deferredQuery, filter, sort, dir]);
  const sortDef = SORTS.find((s) => s.id === sort) ?? SORTS[0];
  const dirLabel = dir === "asc" ? sortDef.asc : sortDef.desc;

  const exitSelect = useCallback(() => {
    setSelecting(false);
    setSelected(new Set());
  }, []);

  useEffect(() => {
    if (!selecting) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && exitSelect();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selecting, exitSelect]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.kind === "error" ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allVisibleSelected = visible.length > 0 && visible.every((s) => selected.has(s.id));
  const selectAllVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((s) => next.delete(s.id));
      else visible.forEach((s) => next.add(s.id));
      return next;
    });

  const applyMonitored = (monitored: boolean) => {
    const ids = [...selected];
    if (ids.length === 0) return;
    const before = new Map(overrides);
    // Optimistic: flip the cards now, undo if Sonarr refuses.
    setOverrides((prev) => {
      const next = new Map(prev);
      ids.forEach((id) => next.set(id, monitored));
      return next;
    });
    startTransition(async () => {
      const result = await setMonitored(ids, monitored);
      if (result.ok) {
        setToast({ kind: "ok", text: `${monitored ? "Monitoring" : "Stopped monitoring"} ${ids.length} ${ids.length === 1 ? "show" : "shows"}` });
        exitSelect();
      } else {
        setOverrides(before);
        setToast({ kind: "error", text: result.error });
      }
    });
  };

  const summary = [
    `${series.length} ${series.length === 1 ? "show" : "shows"}`,
    airingThisWeek ? `${airingThisWeek} airing this week` : null,
    counts.missing ? `${counts.missing} with missing episodes` : null,
  ].filter(Boolean);

  return (
    <main className={`mx-auto w-full max-w-[1600px] flex-1 pb-4 ${selecting ? "pb-40 md:pb-28" : ""}`}>
      <div className="flex items-end gap-3 px-safe pt-6 sm:px-6 sm:pt-8">
        <div className="min-w-0 flex-1">
          <h1 className="text-[28px] font-bold leading-none tracking-tight sm:text-4xl">Library</h1>
          <p className="mt-2 text-sm text-muted">{summary.join(" · ")}</p>
        </div>
        <Link href="/add" className="tap flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent pl-3 pr-4 text-sm font-semibold text-accent-fg shadow-sm hover:opacity-90">
          <PlusIcon className="size-[18px]" />
          Add<span className="max-sm:hidden"> show</span>
        </Link>
      </div>

      <div className="relative z-20 mt-4 md:sticky md:top-0 border-b border-line bg-background/85 backdrop-blur-xl backdrop-saturate-150">
        <div className="flex flex-wrap items-center gap-2 px-safe pt-2 sm:flex-nowrap sm:px-6">
          <div className="relative min-w-0 basis-full sm:max-w-md sm:flex-1 sm:basis-auto">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search shows"
              enterKeyHint="search"
              className="h-10 w-full rounded-full border border-transparent bg-surface-2 pl-10 pr-9 text-base outline-none transition-colors placeholder:text-muted focus:border-accent/60 focus:bg-surface sm:text-sm [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-foreground"
              >
                <XIcon className="size-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => (selecting ? exitSelect() : setSelecting(true))}
            aria-pressed={selecting}
            className={`tap flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors sm:order-last ${
              selecting ? "bg-accent text-accent-fg" : "bg-surface-2 hover:bg-line"
            }`}
          >
            {selecting ? <XIcon className="size-4" /> : <CheckCircleIcon className="size-4 text-muted" />}
            <span>{selecting ? "Done" : "Select"}</span>
          </button>
          <div className="flex h-10 shrink-0 items-center rounded-full bg-surface-2 text-sm font-medium ml-auto">
            <label className="relative flex h-full cursor-pointer items-center gap-1.5 rounded-l-full pl-3.5 pr-2.5 transition-colors focus-within:ring-2 focus-within:ring-accent/60 hover:bg-line">
              <SortIcon className="size-4 text-muted" />
              <span className="sr-only">Sort by </span>
              <span>{sortDef.label}</span>
              <ChevronDown className="size-4 text-muted" />
              {/* Native select on top, invisible: keeps the phone's own picker and accessibility. */}
              <select
                value={sort}
                onChange={(e) => {
                  const next = e.target.value as Sort;
                  const nextDir = SORTS.find((s) => s.id === next)?.dir ?? "asc";
                  sortStore.set({ sort: next, dir: nextDir });
                }}
                className="absolute inset-0 cursor-pointer appearance-none opacity-0"
              >
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <span className="h-5 w-px bg-line" aria-hidden="true" />
            <button
              type="button"
              onClick={() => {
                sortStore.set({ sort, dir: dir === "asc" ? "desc" : "asc" });
              }}
              title={dirLabel}
              aria-label={`Sort direction: ${dirLabel}. Tap to reverse.`}
              className="tap flex h-full cursor-pointer items-center rounded-r-full pl-2.5 pr-3.5 text-muted transition-colors hover:bg-line hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            >
              <ArrowUpIcon className={`size-4 transition-transform duration-200 ${dir === "desc" ? "rotate-180" : ""}`} />
            </button>
          </div>
        </div>

        <div className="scrollbar-none flex gap-1.5 overflow-x-auto px-safe py-2.5 sm:px-6" role="group" aria-label="Filter shows">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                aria-pressed={active}
                className={`tap flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium ${
                  active ? "bg-foreground text-background" : "text-muted hover:bg-surface-2 hover:text-foreground"
                }`}
              >
                {f.label}
                <span className={`tabular-nums ${active ? "opacity-60" : "opacity-70"}`}>{counts[f.id]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center px-safe py-24 text-center">
          <p className="font-medium">{series.length === 0 ? "No shows yet" : "No matches"}</p>
          <p className="mt-1 text-sm text-muted">
            {series.length === 0 ? "Shows you add will appear here." : "Try a different search or filter."}
          </p>
          {series.length === 0 && (
            <Link href="/add" className="btn-primary tap mt-5 gap-1.5">
              <PlusIcon className="size-4" />
              Add a show
            </Link>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-x-3 gap-y-6 px-safe pt-5 sm:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] sm:gap-x-5 sm:gap-y-8 sm:px-6">
          {visible.map((s, i) => (
            // content-visibility clips painting to the box, so pad it (and pull it back with a negative margin)
            // to leave room for the hover lift, its shadow and the selection ring.
            <li key={s.id} className="-m-3 p-3 [content-visibility:auto] [contain-intrinsic-size:auto_284px]">
              <SeriesTile
                series={s}
                eager={i < 12}
                selecting={selecting}
                selected={selected.has(s.id)}
                onToggle={() => toggle(s.id)}
              />
            </li>
          ))}
        </ul>
      )}

      {selecting && (
        <div
          role="toolbar"
          aria-label="Batch actions"
          className="fixed inset-x-0 bottom-[calc(var(--tab-bar)+var(--tab-bar-inset))] z-40 px-3 pb-3 md:bottom-6 md:left-[var(--shell-offset,15rem)] md:px-6 md:pb-0"
        >
          <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2 rounded-2xl bg-surface/95 p-2 pl-4 shadow-[0_16px_40px_-12px_var(--shadow)] ring-1 ring-line backdrop-blur-xl">
            <div className="mr-auto flex min-w-0 items-center gap-3">
              <span className="text-sm font-semibold tabular-nums" aria-live="polite">
                {selected.size} selected
              </span>
              <button type="button" onClick={selectAllVisible} className="text-sm font-medium text-accent hover:underline">
                {allVisibleSelected ? "Clear" : `Select all ${visible.length}`}
              </button>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <button
                type="button"
                disabled={selected.size === 0 || pending}
                onClick={() => applyMonitored(true)}
                className="tap flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-40 sm:flex-none"
              >
                <BookmarkIcon filled className="size-4" />
                Monitor
              </button>
              <button
                type="button"
                disabled={selected.size === 0 || pending}
                onClick={() => applyMonitored(false)}
                className="tap flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-surface-2 px-4 text-sm font-semibold hover:bg-line disabled:opacity-40 sm:flex-none"
              >
                <BookmarkOffIcon className="size-4" />
                Unmonitor
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role={toast.kind === "error" ? "alert" : "status"}
          className={`fixed left-1/2 top-[calc(0.75rem+env(safe-area-inset-top))] z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium shadow-lg md:top-6 ${
            toast.kind === "error" ? "bg-rose-600 text-white" : "bg-foreground text-background"
          }`}
        >
          {toast.kind === "ok" ? <CheckIcon className="size-4 shrink-0" /> : null}
          <span>{toast.text}</span>
        </div>
      )}
    </main>
  );
}

type TileProps = { series: SeriesCard; eager: boolean; selecting: boolean; selected: boolean; onToggle: () => void };

function SeriesTile({ series: s, eager, selecting, selected, onToggle }: TileProps) {
  const missing = missingCount(s);
  const pct = s.episodeCount > 0 ? Math.min(100, (s.episodeFileCount / s.episodeCount) * 100) : 0;

  const body = (
    <>
      <Poster
        src={s.poster.src}
        fallback={s.poster.fallback}
        title={s.title}
        eager={eager}
        className={`shadow-[0_1px_2px_var(--shadow)] transition duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_12px_28px_-8px_var(--shadow)] group-active:scale-[0.97] ${
          selected ? "ring-[3px] ring-accent ring-offset-2 ring-offset-background" : ""
        }`}
      >
        {!s.monitored && (
          <span className="absolute bottom-2 left-1.5 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/90 backdrop-blur-md sm:left-2">
            <BookmarkOffIcon className="size-3" />
            Unmonitored
          </span>
        )}
        {selecting && (
          <span
            className={`absolute bottom-2 right-2 flex size-6 items-center justify-center rounded-full border-2 shadow-sm transition-colors ${
              selected ? "border-accent bg-accent text-accent-fg" : "border-white/90 bg-black/30 text-transparent"
            }`}
            aria-hidden="true"
          >
            <CheckIcon className="size-3.5" />
          </span>
        )}
        {s.nextAiringLabel && (
          <span
            className={`absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow-sm backdrop-blur-md sm:left-2 sm:top-2 sm:text-[11px] ${
              s.airingSoon ? "bg-accent/90 dark:text-black" : "bg-black/55"
            }`}
          >
            {s.nextAiringLabel}
          </span>
        )}
        {missing > 0 && (
          <>
            <span className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold tabular-nums text-white shadow-sm sm:right-2 sm:top-2">
              {missing}
              <span className="sr-only"> missing episodes</span>
            </span>
            <div className="absolute inset-x-0 bottom-0 h-1 bg-black/40" aria-hidden="true">
              <div className="h-full bg-white/90" style={{ width: `${pct}%` }} />
            </div>
          </>
        )}
      </Poster>
      <div className="mt-2 px-0.5">
        <h2 className="truncate text-[13px] font-semibold leading-snug sm:text-sm">{s.title}</h2>
        <p className="mt-0.5 truncate text-[11px] text-muted sm:text-xs">
          {[s.year > 0 ? s.year : null, s.network].filter(Boolean).join(" · ")}
          {s.status === "ended" && <span className="sr-only"> · Ended</span>}
        </p>
      </div>
    </>
  );

  if (selecting) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={selected}
        aria-label={`${s.title}${s.monitored ? "" : " (unmonitored)"}`}
        className="group block w-full rounded-xl text-left outline-offset-4 focus-visible:outline-2 focus-visible:outline-accent"
      >
        {body}
      </button>
    );
  }
  return (
    <Link href={`/series/${s.id}`} className="group block rounded-xl outline-offset-4 focus-visible:outline-2 focus-visible:outline-accent">
      {body}
    </Link>
  );
}
