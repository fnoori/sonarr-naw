"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { LookupResult } from "@/lib/add-series";
import { AlertIcon, CheckCircleIcon, PlusIcon, SearchIcon, Spinner, XIcon } from "../icons";
import { Poster } from "../poster";
import { StatusBadge } from "../status-badge";
import { AddSheet } from "./add-sheet";

export type AddFormData = {
  rootFolders: { path: string; freeSpace: number | null; accessible: boolean }[];
  profiles: { id: number; name: string }[];
  tags: { id: number; label: string }[];
};

type Fetched = { term: string; results: LookupResult[]; error?: undefined } | { term: string; error: string; results?: undefined };

type State =
  | { status: "idle" }
  | { status: "loading"; results: LookupResult[] }
  | { status: "done"; term: string; results: LookupResult[] }
  | { status: "error"; error: string };

const TERM_KEY = "sonarr-naw:add-term";

export function AddShows({ data }: { data: AddFormData }) {
  const [term, setTerm] = useState("");
  const [fetched, setFetched] = useState<Fetched | null>(null);
  const [picked, setPicked] = useState<LookupResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Coming back from a show page restores the last search.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(TERM_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only state, read after hydration
      if (saved) setTerm(saved);
    } catch {
      // Storage blocked; start empty.
    }
  }, []);

  const q = term.trim();
  useEffect(() => {
    try {
      sessionStorage.setItem(TERM_KEY, q);
    } catch {
      // Not remembered; fine.
    }
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/series/lookup?${new URLSearchParams({ term: q })}`, { signal: ctrl.signal });
        const body = (await res.json().catch(() => null)) as LookupResult[] | { error?: string } | null;
        if (ctrl.signal.aborted) return;
        if (!res.ok || !Array.isArray(body)) {
          setFetched({ term: q, error: (body && !Array.isArray(body) && body.error) || `Search failed (${res.status}).` });
        } else {
          setFetched({ term: q, results: body });
        }
      } catch {
        if (!ctrl.signal.aborted) setFetched({ term: q, error: "Couldn't reach this app's server. Try again." });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, attempt]);

  // While a new search runs, the last results stay up, faded.
  const state: State =
    q.length < 2
      ? { status: "idle" }
      : fetched?.term !== q
        ? { status: "loading", results: fetched?.results ?? [] }
        : fetched.error !== undefined
          ? { status: "error", error: fetched.error }
          : { status: "done", term: q, results: fetched.results };
  const retry = () => {
    setFetched(null);
    setAttempt((a) => a + 1);
  };

  const results = state.status === "done" || state.status === "loading" ? state.results : [];
  const noSetup = data.rootFolders.length === 0 || data.profiles.length === 0;

  return (
    <main className="mx-auto w-full max-w-[1600px] flex-1 pb-4">
      <div className="px-safe pt-6 sm:px-6 sm:pt-8">
        <h1 className="text-[28px] font-bold leading-none tracking-tight sm:text-4xl">Add a show</h1>
        <p className="mt-2 text-sm text-muted">Search by name, or paste a TVDB or IMDb id, or an IMDb or TMDB link.</p>
      </div>

      <div className="relative z-20 mt-4 md:sticky md:top-0 border-b border-line bg-background/85 px-safe py-2.5 backdrop-blur-xl backdrop-saturate-150 sm:px-6">
        <div className="relative max-w-2xl">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input
            ref={inputRef}
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Show name"
            aria-label="Search for a show to add"
            enterKeyHint="search"
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="h-12 w-full rounded-2xl border border-transparent bg-surface-2 pl-12 pr-11 text-base outline-none transition-colors placeholder:text-muted focus:border-accent/60 focus:bg-surface [&::-webkit-search-cancel-button]:hidden"
          />
          {state.status === "loading" ? (
            <Spinner className="absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
          ) : (
            term && (
              <button
                type="button"
                onClick={() => {
                  setTerm("");
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-foreground"
              >
                <XIcon className="size-4" />
              </button>
            )
          )}
        </div>
      </div>

      {noSetup && (
        <div className="mx-safe mt-4 flex max-w-2xl items-start gap-3 rounded-2xl bg-amber-500/12 px-4 py-3 text-sm sm:mx-6">
          <AlertIcon className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <p>
            Sonarr needs {data.rootFolders.length === 0 ? "a root folder" : "a quality profile"} before shows can be added. Set one up in Sonarr&rsquo;s settings first.
          </p>
        </div>
      )}

      {state.status === "idle" && <Empty title="Find a show" body="Results come from Sonarr's own show search, the same one its Add New page uses." />}
      {state.status === "error" && <Empty tone="error" title="Search failed" body={state.error} action={{ label: "Try again", onClick: retry }} />}
      {state.status === "done" && results.length === 0 && <Empty title="No shows found" body={`Nothing matched “${state.term}”. Check the spelling or try the TVDB id.`} />}
      {state.status === "loading" && results.length === 0 && <ResultsSkeleton />}

      {results.length > 0 && (
        <ul
          className={`grid gap-px px-safe pt-3 transition-opacity sm:px-6 lg:grid-cols-2 lg:gap-x-6 2xl:grid-cols-3 ${state.status === "loading" ? "opacity-60" : ""}`}
          aria-busy={state.status === "loading"}
        >
          {results.map((r, i) => (
            <ResultRow key={r.tvdbId} result={r} eager={i < 6} onPick={() => setPicked(r)} />
          ))}
        </ul>
      )}

      <AddSheet show={picked} data={data} onClose={() => setPicked(null)} />
    </main>
  );
}

function ResultRow({ result: r, eager, onPick }: { result: LookupResult; eager: boolean; onPick: () => void }) {
  const meta = [r.year || null, r.network, r.seasonCount ? `${r.seasonCount} season${r.seasonCount === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ");
  const body = (
    <>
      <Poster src={r.poster.src} fallback={r.poster.fallback} title={r.title} eager={eager} className="w-[4.5rem] shrink-0 rounded-lg sm:w-20" />
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 text-[15px] font-semibold leading-snug sm:text-base">{r.title}</h2>
          {r.libraryId ? (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircleIcon className="size-3.5" />
              In library
            </span>
          ) : (
            <span className="hidden shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-fg sm:flex">
              <PlusIcon className="size-3.5" />
              Add
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-[13px] text-muted">{meta}</p>
        <StatusBadge status={r.status} className="mt-1 text-muted" />
        {r.overview && <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug text-foreground/75 sm:line-clamp-3">{r.overview}</p>}
      </div>
    </>
  );
  const cls = "tap flex w-full gap-3 rounded-2xl p-2.5 text-left hover:bg-surface-2 focus-visible:bg-surface-2 sm:gap-4 sm:p-3";
  return (
    <li className="border-b border-line last:border-0 lg:border-0">
      {r.libraryId ? (
        <Link href={`/series/${r.libraryId}`} className={cls}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onPick} className={cls} aria-label={`Add ${r.title}${r.year ? ` (${r.year})` : ""}`}>
          {body}
        </button>
      )}
    </li>
  );
}

function ResultsSkeleton() {
  return (
    <ul className="grid gap-px px-safe pt-3 sm:px-6 lg:grid-cols-2 lg:gap-x-6 2xl:grid-cols-3" aria-busy="true" aria-label="Searching">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="flex gap-3 p-2.5 sm:gap-4 sm:p-3">
          <div className="aspect-[2/3] w-[4.5rem] shrink-0 animate-pulse rounded-lg bg-surface-2 sm:w-20" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-4 w-1/2 animate-pulse rounded bg-surface-2" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-surface-2" />
            <div className="h-3 w-full animate-pulse rounded bg-surface-2" />
            <div className="h-3 w-4/5 animate-pulse rounded bg-surface-2" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Empty({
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
    <div className="flex flex-col items-center px-6 py-20 text-center">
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
