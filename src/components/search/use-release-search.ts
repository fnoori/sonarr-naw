"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Release } from "@/lib/releases";

export type SearchTarget =
  | { kind: "episode"; episodeId: number; title: string; subtitle?: string }
  | { kind: "season"; seriesId: number; seasonNumber: number; title: string; subtitle?: string };

export type SearchState =
  | { status: "idle" }
  | { status: "loading"; startedAt: number }
  | { status: "done"; releases: Release[]; fetchedAt: number }
  | { status: "error"; error: string; timedOut: boolean }
  | { status: "cancelled" };

/** Sonarr forgets search results after 30 minutes, after which they can't be grabbed. */
export const RESULTS_TTL_MS = 30 * 60_000;

// Results kept for this page session, so reopening a search is instant.
const cache = new Map<string, { releases: Release[]; fetchedAt: number }>();

export function targetKey(t: SearchTarget): string {
  return t.kind === "episode" ? `e:${t.episodeId}` : `s:${t.seriesId}:${t.seasonNumber}`;
}

function targetUrl(t: SearchTarget): string {
  const p: Record<string, string> =
    t.kind === "episode" ? { episodeId: String(t.episodeId) } : { seriesId: String(t.seriesId), season: String(t.seasonNumber) };
  return `/api/releases?${new URLSearchParams(p)}`;
}

/**
 * Runs an interactive search for the target when mounted (or reuses recent results) and
 * cancels it on unmount. Mount it with a key per target.
 */
export function useReleaseSearch(target: SearchTarget) {
  const [state, setState] = useState<SearchState>(() => {
    const hit = cache.get(targetKey(target));
    if (hit && Date.now() - hit.fetchedAt < RESULTS_TTL_MS) return { status: "done", releases: hit.releases, fetchedAt: hit.fetchedAt };
    return { status: "loading", startedAt: Date.now() };
  });
  const controller = useRef<AbortController | null>(null);

  // Fetches results; only touches state once the request settles.
  const load = useCallback(
    async (ac: AbortController) => {
      controller.current?.abort();
      controller.current = ac;
      try {
        const res = await fetch(targetUrl(target), { signal: ac.signal, cache: "no-store" });
        const body = (await res.json().catch(() => null)) as Release[] | { error?: string } | null;
        if (ac.signal.aborted) return;
        if (!res.ok || !Array.isArray(body)) {
          const error = (body && !Array.isArray(body) && body.error) || `Search failed (${res.status}).`;
          setState({ status: "error", error, timedOut: res.status === 504 });
          return;
        }
        const fetchedAt = Date.now();
        cache.set(targetKey(target), { releases: body, fetchedAt });
        setState({ status: "done", releases: body, fetchedAt });
      } catch {
        if (ac.signal.aborted) return;
        setState({ status: "error", error: "Couldn't reach this app's server. Check your connection and try again.", timedOut: false });
      } finally {
        if (controller.current === ac) controller.current = null;
      }
    },
    [target],
  );

  // Start the search on open unless recent results were reused; abort it when the sheet closes.
  const startedRef = useRef(state.status === "loading");
  useEffect(() => {
    if (startedRef.current) {
      startedRef.current = false;
      void load(new AbortController());
    }
    return () => {
      if (!controller.current) return;
      controller.current.abort();
      controller.current = null;
      // Remounted (React dev mode does this): start the interrupted search again.
      startedRef.current = true;
    };
  }, [load]);

  const cancel = useCallback(() => {
    if (!controller.current) return;
    controller.current.abort();
    controller.current = null;
    setState({ status: "cancelled" });
  }, []);

  const retry = useCallback(() => {
    setState({ status: "loading", startedAt: Date.now() });
    void load(new AbortController());
  }, [load]);

  return { state, cancel, retry };
}
