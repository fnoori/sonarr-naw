"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  bestKey,
  filterReleases,
  NATURAL_DIR,
  NO_FILTERS,
  qualityBucket,
  SORT_LABELS,
  sortReleases,
  type Filters,
  type Release,
  type SortDir,
  type SortKey,
} from "@/lib/releases";
import { AlertIcon, CheckCircleIcon, ChevronDown, RefreshIcon, SearchIcon, SortIcon, XIcon } from "../icons";
import { ReleaseCard, ReleaseTable, type GrabState } from "./release-list";
import { RESULTS_TTL_MS, targetKey, useReleaseSearch, type SearchTarget } from "./use-release-search";

const PREFS_KEY = "sonarr-naw:release-prefs";
type Prefs = { sort: SortKey; dir: SortDir; approvedOnly: boolean };
const DEFAULT_PREFS: Prefs = { sort: "rank", dir: "asc", approvedOnly: false };

function loadPrefs(): Prefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
    if (!raw) return DEFAULT_PREFS;
    return {
      sort: raw.sort && raw.sort in SORT_LABELS ? raw.sort : DEFAULT_PREFS.sort,
      dir: raw.dir === "asc" || raw.dir === "desc" ? raw.dir : DEFAULT_PREFS.dir,
      approvedOnly: raw.approvedOnly === true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // Private mode or storage blocked: the choice just isn't remembered.
  }
}

// Releases already sent this page session, so reopening a search still shows them as sent.
const sentKeys = new Set<string>();

/** Interactive search results: a bottom sheet on phones, a side panel on larger screens. */
export function ReleaseSheet({ target, onClose, onGrabbed }: { target: SearchTarget | null; onClose: () => void; onGrabbed: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = target !== null;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label={target ? `Releases for ${target.title}` : "Releases"}
      className="m-0 mt-auto h-sheet max-h-none w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-foreground shadow-2xl ring-1 ring-line backdrop:bg-black/40 backdrop:backdrop-blur-sm sm:ml-auto sm:mr-0 sm:mt-0 sm:h-dvh sm:w-[min(100vw,40rem)] sm:rounded-none sm:rounded-l-3xl lg:w-[min(100vw,68rem)]"
    >
      {target && <SheetBody key={targetKey(target)} target={target} onClose={onClose} onGrabbed={onGrabbed} />}
    </dialog>
  );
}

function SheetBody({ target, onClose, onGrabbed }: { target: SearchTarget; onClose: () => void; onGrabbed: () => void }) {
  const { state, cancel, retry } = useReleaseSearch(target);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [filters, setFilters] = useState<Filters>(() => ({ ...NO_FILTERS, approvedOnly: prefs.approvedOnly }));
  const [expanded, setExpanded] = useState<string | null>(null);
  const [grabs, setGrabs] = useState<Record<string, GrabState>>({});
  const [expired, setExpired] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const updatePrefs = (p: Partial<Prefs>) => {
    const next = { ...prefs, ...p };
    setPrefs(next);
    savePrefs(next);
  };
  const setSort = (sort: SortKey) => updatePrefs({ sort, dir: sort === prefs.sort ? (prefs.dir === "asc" ? "desc" : "asc") : NATURAL_DIR[sort] });
  const setApprovedOnly = (approvedOnly: boolean) => {
    setFilters((f) => ({ ...f, approvedOnly }));
    updatePrefs({ approvedOnly });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const releases = useMemo(() => (state.status === "done" ? state.releases : []), [state]);
  const fetchedAt = state.status === "done" ? state.fetchedAt : 0;
  const best = useMemo(() => bestKey(releases), [releases]);
  const shown = useMemo(() => sortReleases(filterReleases(releases, filters), prefs.sort, prefs.dir), [releases, filters, prefs.sort, prefs.dir]);
  const rejectedCount = releases.filter((r) => !r.approved).length;

  const grabStateOf = (r: Release): GrabState => grabs[r.key] ?? (sentKeys.has(r.key) ? { state: "sent" } : { state: "idle" });

  async function grab(r: Release) {
    if (fetchedAt && Date.now() - fetchedAt > RESULTS_TTL_MS) {
      setExpired(true);
      return;
    }
    setGrabs((g) => ({ ...g, [r.key]: { state: "grabbing" } }));
    try {
      const res = await fetch("/api/releases/grab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guid: r.guid,
          indexerId: r.indexerId,
          ...(target.kind === "episode" ? { episodeId: target.episodeId } : { seriesId: target.seriesId, seasonNumber: target.seasonNumber }),
        }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string; expired?: boolean } | null;
      if (res.ok) {
        sentKeys.add(r.key);
        setGrabs((g) => ({ ...g, [r.key]: { state: "sent" } }));
        setToast(`Sent ${r.quality} to your download client`);
        onGrabbed();
        return;
      }
      if (body?.expired) {
        setExpired(true);
        setGrabs((g) => ({ ...g, [r.key]: { state: "idle" } }));
        return;
      }
      setGrabs((g) => ({ ...g, [r.key]: { state: "error", error: body?.error ?? `Sonarr couldn't grab it (${res.status}).` } }));
    } catch {
      setGrabs((g) => ({ ...g, [r.key]: { state: "error", error: "Couldn't reach this app's server. Try again." } }));
    }
  }

  const searchAgain = () => {
    setExpired(false);
    setGrabs({});
    setExpanded(null);
    retry();
  };

  const packs = target.kind === "season" ? shown.filter((r) => r.fullSeason) : [];
  const singles = target.kind === "season" ? shown.filter((r) => !r.fullSeason) : shown;
  const listProps = {
    best,
    expanded,
    onToggle: (key: string) => setExpanded((k) => (k === key ? null : key)),
    grabStateOf,
    onGrab: grab,
    showEpisodes: target.kind === "season",
  };

  return (
    <div className="relative flex h-full flex-col pb-safe sm:pb-0">
      <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden="true" />
      <header className="flex shrink-0 items-start gap-2 px-4 pb-2 pt-3 sm:px-5 sm:pt-5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Interactive search</p>
          <h2 className="mt-0.5 truncate text-lg font-bold leading-tight tracking-tight">{target.title}</h2>
          <p className="mt-0.5 truncate text-[13px] text-muted">
            {target.subtitle}
            {state.status === "done" && (
              <>
                {target.subtitle ? " · " : ""}
                {releases.length} release{releases.length === 1 ? "" : "s"}
              </>
            )}
          </p>
        </div>
        {state.status === "done" && (
          <button
            type="button"
            onClick={searchAgain}
            aria-label="Search again"
            title="Search again"
            className="tap flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted hover:text-foreground"
          >
            <RefreshIcon className="size-4" />
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="tap flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted hover:text-foreground">
          <XIcon className="size-4" />
        </button>
      </header>

      {state.status === "done" && releases.length > 0 && (
        <Toolbar
          releases={releases}
          filters={filters}
          setFilters={setFilters}
          setApprovedOnly={setApprovedOnly}
          rejectedCount={rejectedCount}
          prefs={prefs}
          setSort={setSort}
          setDir={(dir) => updatePrefs({ dir })}
        />
      )}

      {expired && (
        <div className="mx-4 mb-2 flex items-center gap-3 rounded-2xl bg-amber-500/12 px-4 py-3 text-sm sm:mx-5">
          <AlertIcon className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <p className="min-w-0 flex-1">
            <span className="font-semibold">These results expired.</span> Sonarr keeps them for 30 minutes.
          </p>
          <button type="button" onClick={searchAgain} className="tap shrink-0 rounded-full bg-amber-500 px-3.5 py-1.5 text-[13px] font-semibold text-black">
            Search again
          </button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {state.status === "loading" && <Searching startedAt={state.startedAt} onCancel={cancel} />}
        {state.status === "cancelled" && (
          <Message title="Search cancelled" body="Sonarr may finish it in the background, but nothing will be grabbed." action={{ label: "Search again", onClick: retry }} />
        )}
        {state.status === "error" && (
          <Message
            tone="error"
            title={state.timedOut ? "Indexers took too long" : "Search failed"}
            body={state.error}
            action={{ label: "Try again", onClick: retry }}
          />
        )}
        {state.status === "done" && releases.length === 0 && (
          <Message title="No releases found" body="None of your indexers had anything for this. Try again later." action={{ label: "Search again", onClick: searchAgain }} />
        )}
        {state.status === "done" && releases.length > 0 && shown.length === 0 && (
          <Message
            title="Nothing matches these filters"
            body={`${releases.length} release${releases.length === 1 ? " is" : "s are"} hidden.`}
            action={{ label: "Clear filters", onClick: () => setFilters({ ...NO_FILTERS }) }}
          />
        )}
        {state.status === "done" && shown.length > 0 && (
          <>
            {packs.length > 0 && <Group label="Season packs" count={packs.length} releases={packs} sort={prefs} setSort={setSort} {...listProps} />}
            <Group label={packs.length > 0 ? "Single episodes" : null} count={singles.length} releases={singles} sort={prefs} setSort={setSort} {...listProps} />
          </>
        )}
      </div>

      {toast && (
        <div
          role="status"
          className="pointer-events-none absolute inset-x-0 bottom-[max(env(safe-area-inset-bottom),1rem)] flex justify-center px-4 sm:bottom-6"
        >
          <p className="flex items-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-lg">
            <CheckCircleIcon className="size-4 text-emerald-400" />
            {toast}
          </p>
        </div>
      )}
    </div>
  );
}

function Group({
  label,
  count,
  releases,
  sort,
  setSort,
  ...listProps
}: {
  label: string | null;
  count: number;
  releases: Release[];
  sort: { sort: SortKey; dir: SortDir };
  setSort: (k: SortKey) => void;
} & Omit<Parameters<typeof ReleaseCard>[0], "release">) {
  if (releases.length === 0) return null;
  return (
    <section className="pb-2">
      {label && (
        <h3 className="sticky top-0 z-10 bg-surface/95 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted backdrop-blur sm:px-5">
          {label} <span className="tabular-nums">· {count}</span>
        </h3>
      )}
      <ul className="lg:hidden">
        {releases.map((r) => (
          <ReleaseCard key={r.key} release={r} {...listProps} />
        ))}
      </ul>
      <div className="hidden lg:block">
        <ReleaseTable releases={releases} sort={sort} setSort={setSort} {...listProps} />
      </div>
    </section>
  );
}

function Toolbar({
  releases,
  filters,
  setFilters,
  setApprovedOnly,
  rejectedCount,
  prefs,
  setSort,
  setDir,
}: {
  releases: Release[];
  filters: Filters;
  setFilters: (f: Filters | ((f: Filters) => Filters)) => void;
  setApprovedOnly: (v: boolean) => void;
  rejectedCount: number;
  prefs: Prefs;
  setSort: (k: SortKey) => void;
  setDir: (d: SortDir) => void;
}) {
  const qualities = useMemo(() => {
    const seen = new Map<string, number>();
    for (const r of releases) seen.set(qualityBucket(r), Math.max(seen.get(qualityBucket(r)) ?? 0, r.resolution));
    return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([q]) => q);
  }, [releases]);
  const indexers = useMemo(() => [...new Set(releases.map((r) => r.indexer))].sort(), [releases]);
  const protocols = new Set(releases.map((r) => r.protocol));
  const bothProtocols = protocols.has("torrent") && protocols.has("usenet");

  const toggleQuality = (q: string) =>
    setFilters((f) => ({ ...f, qualities: f.qualities.includes(q) ? f.qualities.filter((x) => x !== q) : [...f.qualities, q] }));

  return (
    <div className="shrink-0 space-y-2 border-b border-line pb-2.5">
      <div className="flex items-center gap-2 px-4 sm:px-5">
        <div className="relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={filters.text}
            onChange={(e) => setFilters((f) => ({ ...f, text: e.target.value }))}
            placeholder="Filter releases"
            aria-label="Filter releases by title or group"
            className="h-9 w-full rounded-full bg-surface-2 pl-9 pr-3 text-base outline-none placeholder:text-muted focus:ring-2 focus:ring-accent/50 sm:text-sm"
          />
        </div>
        {/* The table's column headers sort on large screens. */}
        <label className="relative flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface-2 pl-3 pr-7 text-[13px] font-medium lg:hidden">
          <SortIcon className="size-4 text-muted" />
          <span className="sr-only">Sort by</span>
          <select
            value={prefs.sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="appearance-none bg-transparent text-base outline-none sm:text-[13px]"
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
              <option key={k} value={k}>
                {SORT_LABELS[k]}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 text-muted" />
        </label>
        <button
          type="button"
          onClick={() => setDir(prefs.dir === "asc" ? "desc" : "asc")}
          aria-label={prefs.dir === "asc" ? "Ascending, switch to descending" : "Descending, switch to ascending"}
          title={prefs.dir === "asc" ? "Ascending" : "Descending"}
          className="tap flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted hover:text-foreground lg:hidden"
        >
          <SortIcon className={`size-4 transition-transform ${prefs.dir === "asc" ? "-scale-y-100" : ""}`} />
        </button>
      </div>

      <div className="scrollbar-none flex gap-1.5 overflow-x-auto px-4 sm:px-5">
        {rejectedCount > 0 && (
          <Chip on={filters.approvedOnly} onClick={() => setApprovedOnly(!filters.approvedOnly)}>
            Approved only
            <span className="ml-1 text-[11px] font-medium opacity-70">({rejectedCount} rejected)</span>
          </Chip>
        )}
        {qualities.length > 1 &&
          qualities.map((q) => (
            <Chip key={q} on={filters.qualities.includes(q)} onClick={() => toggleQuality(q)}>
              {q}
            </Chip>
          ))}
        {bothProtocols &&
          (["torrent", "usenet"] as const).map((p) => (
            <Chip key={p} on={filters.protocol === p} onClick={() => setFilters((f) => ({ ...f, protocol: f.protocol === p ? "all" : p }))}>
              {p === "torrent" ? "Torrent" : "Usenet"}
            </Chip>
          ))}
        {indexers.length >= 3 && (
          <label
            className={`relative flex h-8 shrink-0 items-center rounded-full pl-3 pr-7 text-[13px] font-semibold ring-1 ${filters.indexer ? "bg-accent text-accent-fg ring-accent" : "ring-line hover:bg-surface-2"}`}
          >
            <span className="sr-only">Indexer</span>
            <select
              value={filters.indexer ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, indexer: e.target.value || null }))}
              className="appearance-none bg-transparent text-base outline-none sm:text-[13px]"
            >
              <option value="">All indexers</option>
              {indexers.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 size-3.5" />
          </label>
        )}
      </div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`tap flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold ring-1 ${on ? "bg-accent text-accent-fg ring-accent" : "ring-line hover:bg-surface-2"}`}
    >
      {children}
    </button>
  );
}

function Searching({ startedAt, onCancel }: { startedAt: number; onCancel: () => void }) {
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const secs = Math.max(0, Math.floor((now - startedAt) / 1000));
  // Eases toward full without claiming a real percentage; indexers don't report progress.
  const pct = Math.min(95, (1 - Math.exp(-secs / 30)) * 100);
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="flex items-center gap-3 px-4 pb-3 pt-1 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">
            Searching indexers <span className="tabular-nums text-muted">· {secs}s</span>
          </p>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full bg-accent transition-[width] duration-1000 ease-linear" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-muted">{secs < 20 ? "This usually takes 10 to 60 seconds." : "Some indexers are slow. Hang tight, or cancel and try later."}</p>
        </div>
        <button type="button" onClick={onCancel} className="tap shrink-0 rounded-full bg-surface-2 px-3.5 py-2 text-[13px] font-semibold hover:bg-line">
          Cancel
        </button>
      </div>
      <ul className="border-t border-line">
        {Array.from({ length: 7 }, (_, i) => (
          <li key={i} className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
            <div className="flex-1 space-y-2">
              <div className="flex gap-2">
                <div className="h-5 w-20 animate-pulse rounded-md bg-surface-2" />
                <div className="h-5 w-14 animate-pulse rounded-md bg-surface-2" />
                <div className="h-5 w-10 animate-pulse rounded-md bg-surface-2" />
              </div>
              <div className="h-3.5 w-3/5 animate-pulse rounded bg-surface-2" />
            </div>
            <div className="h-9 w-[4.5rem] animate-pulse rounded-full bg-surface-2" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Message({
  title,
  body,
  action,
  tone = "neutral",
}: {
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
  tone?: "neutral" | "error";
}) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className={`flex size-12 items-center justify-center rounded-full ${tone === "error" ? "bg-rose-500/12 text-rose-500" : "bg-surface-2 text-muted"}`}>
        {tone === "error" ? <AlertIcon className="size-6" /> : <SearchIcon className="size-6" />}
      </span>
      <p className="mt-3 text-[15px] font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>
      {action && (
        <button type="button" onClick={action.onClick} className="tap mt-4 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-fg">
          {action.label}
        </button>
      )}
    </div>
  );
}
