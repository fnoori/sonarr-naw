"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { badgeOf, code, statusOf, STATUS_STYLE, type CalendarEpisode } from "@/lib/calendar";
import { ChevronDown } from "../icons";
import { Poster } from "../poster";

const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

export function airTime(ep: CalendarEpisode) {
  return ep.airDateUtc ? timeFmt.format(new Date(ep.airDateUtc)) : "TBA";
}

export function episodeHref(ep: CalendarEpisode) {
  return `/series/${ep.seriesId}?season=${ep.seasonNumber}#season-${ep.seasonNumber}`;
}

/** One episode in a day list: poster, show, episode, air time, status and badges. */
export function EpisodeRow({ episode: ep, now }: { episode: CalendarEpisode; now: number }) {
  const [open, setOpen] = useState(false);
  const overviewId = useId();
  const status = statusOf(ep, now);
  const style = STATUS_STYLE[status];
  const badge = badgeOf(ep);
  const dim = status === "unmonitored" || !ep.monitored;
  const pct = ep.download ? Math.round(ep.download.progress * 100) : 0;
  const meta = [airTime(ep), ep.network, ep.runtime ? `${ep.runtime} min` : null].filter(Boolean).join(" · ");

  return (
    <li className="relative border-b border-line last:border-0">
      <span aria-hidden="true" className={`absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full ${style.bar}`} />
      <div className="flex items-stretch">
        <Link
          href={episodeHref(ep)}
          className={`flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-1 transition-colors hover:bg-surface-2/50 active:bg-surface-2 sm:pl-5 ${dim ? "opacity-60" : ""}`}
        >
          <Poster src={ep.poster.src} fallback={ep.poster.fallback} title={ep.seriesTitle} className="w-11 shrink-0 rounded-lg! sm:w-12" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] tabular-nums text-muted">{meta}</p>
            <p className="mt-0.5 truncate text-[15px] font-semibold leading-snug">{ep.seriesTitle}</p>
            <p className="truncate text-sm text-foreground/75">
              <span className="font-medium tabular-nums">{code(ep)}</span>
              <span className="text-muted"> · </span>
              {ep.title}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${style.text}`}>
                <span className={`size-1.5 rounded-full ${style.dot} ${status === "airing" ? "animate-pulse" : ""}`} aria-hidden="true" />
                {style.label}
                {status === "downloading" && <span className="tabular-nums">{pct}%</span>}
              </span>
              {badge && <span className="rounded-md bg-accent/12 px-1.5 py-px text-[11px] font-semibold text-accent">{badge}</span>}
            </div>
            {status === "downloading" && (
              <div className="mt-1.5 h-1 max-w-40 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Download progress">
                <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
              </div>
            )}
          </div>
        </Link>
        {ep.overview ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={overviewId}
            aria-label={open ? "Hide summary" : "Show summary"}
            className="tap flex w-11 shrink-0 items-center justify-center text-muted hover:text-foreground sm:w-12"
          >
            <ChevronDown className={`size-5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
          </button>
        ) : (
          <span className="w-3 shrink-0 sm:w-4" />
        )}
      </div>
      {ep.overview && open && (
        <p id={overviewId} className="-mt-1 pb-3.5 pl-[4.75rem] pr-4 text-sm leading-relaxed text-muted sm:pl-[5.5rem] sm:pr-5">
          {ep.overview}
        </p>
      )}
    </li>
  );
}

export function DayList({ episodes, now, empty = "Nothing airing" }: { episodes: CalendarEpisode[]; now: number; empty?: string }) {
  if (episodes.length === 0) {
    return <p className="rounded-2xl bg-surface px-5 py-4 text-sm text-muted ring-1 ring-line">{empty}</p>;
  }
  return (
    <ul className="overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
      {episodes.map((ep) => (
        <EpisodeRow key={ep.id} episode={ep} now={now} />
      ))}
    </ul>
  );
}
