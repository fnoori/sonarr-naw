"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRefreshHandler } from "@/components/shell/pull-to-refresh";
import { addDays, dayKey, parseDay, type CalendarEpisode } from "@/lib/calendar";

type Store = { episodes: Map<number, CalendarEpisode>; weeks: Set<string> };

/**
 * Episodes by week. `want` lists the Sunday keys the screen needs; missing weeks are fetched
 * from /api/calendar in one request. Loaded weeks are refreshed when the app comes back to the
 * foreground, so statuses don't go stale on a phone that was left open.
 */
export function useCalendarData(initial: { episodes: CalendarEpisode[]; weeks: string[] }, want: string[]) {
  const [store, setStore] = useState<Store>(() => ({
    episodes: new Map(initial.episodes.map((e) => [e.id, e])),
    weeks: new Set(initial.weeks),
  }));
  const [loading, setLoading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inflight = useRef(new Set<string>());
  const lastFetch = useRef(0);

  const load = useCallback(async (weeks: string[]) => {
    const keys = [...weeks].sort();
    if (!keys.length) return;
    keys.forEach((k) => inflight.current.add(k));
    const from = parseDay(keys[0])!;
    const to = addDays(parseDay(keys[keys.length - 1])!, 7);
    setLoading((n) => n + 1);
    try {
      const res = await fetch(`/api/calendar?${new URLSearchParams({ start: from.toISOString(), end: to.toISOString() })}`, { cache: "no-store" });
      if (res.redirected || res.status === 401) {
        window.location.assign(res.redirected ? res.url : "/login");
        return;
      }
      const body = (await res.json().catch(() => null)) as CalendarEpisode[] | { error?: string } | null;
      if (!res.ok || !Array.isArray(body)) {
        throw new Error((body && !Array.isArray(body) && body.error) || `Couldn't load the calendar (${res.status}).`);
      }
      lastFetch.current = Date.now();
      setStore((prev) => {
        const episodes = new Map(prev.episodes);
        // Drop what this range had before, so removed or moved episodes disappear.
        for (const [id, ep] of episodes) {
          const t = ep.airDateUtc ? Date.parse(ep.airDateUtc) : NaN;
          if (t >= from.getTime() && t < to.getTime()) episodes.delete(id);
        }
        for (const ep of body) episodes.set(ep.id, ep);
        const loaded = new Set(prev.weeks);
        for (let w = from; w < to; w = addDays(w, 7)) loaded.add(dayKey(w));
        return { episodes, weeks: loaded };
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load the calendar.");
    } finally {
      keys.forEach((k) => inflight.current.delete(k));
      setLoading((n) => n - 1);
    }
  }, []);

  const wantKey = want.join(",");
  useEffect(() => {
    const missing = wantKey.split(",").filter((k) => k && !store.weeks.has(k) && !inflight.current.has(k));
    if (missing.length) void load(missing);
  }, [wantKey, store.weeks, load]);

  // Refresh what's on screen when the app returns to the foreground after a minute or more.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastFetch.current < 60_000) return;
      const onScreen = wantKey.split(",").filter(Boolean);
      setStore((prev) => ({ episodes: prev.episodes, weeks: new Set([...prev.weeks].filter((w) => !onScreen.includes(w))) }));
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [wantKey]);

  // Pull-to-refresh: reload the weeks on screen in place, keeping what's shown until they arrive.
  useRefreshHandler(() => load(wantKey.split(",").filter(Boolean)));

  const retry = useCallback(() => {
    setError(null);
    const missing = wantKey.split(",").filter((k) => k && !store.weeks.has(k) && !inflight.current.has(k));
    if (missing.length) void load(missing);
  }, [wantKey, store.weeks, load]);

  return { episodes: store.episodes, loadedWeeks: store.weeks, loading: loading > 0, error, retry };
}

/** The current time, ticking every minute so "Airing now" starts and ends on its own. */
export function useNow(initial: number) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}
