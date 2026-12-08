"use client";

import { Fragment, useEffect, useState } from "react";
import { formatBytes } from "@/lib/format";
import { formatAge, type Release, type SortDir, type SortKey } from "@/lib/releases";
import { AlertIcon, ArrowUpIcon, CheckIcon, ChevronDown, ClockIcon, DownloadIcon, ExternalIcon, Spinner } from "../icons";

export type GrabState = { state: "idle" } | { state: "grabbing" } | { state: "sent" } | { state: "error"; error: string };

type ListProps = {
  best: string | null;
  expanded: string | null;
  onToggle: (key: string) => void;
  grabStateOf: (r: Release) => GrabState;
  onGrab: (r: Release) => void;
  /** Season searches mix episodes, so say which episode each release covers. */
  showEpisodes: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");

function episodeLabel(r: Release): string | null {
  if (r.fullSeason) return r.seasonNumber !== null ? `Season ${r.seasonNumber}` : "Season pack";
  if (r.episodeNumbers.length === 0) return null;
  const sorted = [...r.episodeNumbers].sort((a, b) => a - b);
  return sorted.length === 1 ? `E${pad(sorted[0])}` : `E${pad(sorted[0])}–E${pad(sorted[sorted.length - 1])}`;
}

function seederTone(n: number | null) {
  if (n === null) return "text-muted";
  if (n === 0) return "text-rose-600 dark:text-rose-400";
  if (n < 5) return "text-amber-600 dark:text-amber-400";
  return "text-emerald-600 dark:text-emerald-400";
}

function Score({ value }: { value: number }) {
  if (value === 0) return null;
  const pos = value > 0;
  return (
    <span
      title="Custom format score"
      className={`rounded-md px-1.5 py-px text-[11px] font-semibold tabular-nums ${pos ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400" : "bg-rose-500/12 text-rose-700 dark:text-rose-400"}`}
    >
      {pos ? "+" : "−"}
      {Math.abs(value)}
    </span>
  );
}

function StatusTag({ release: r, best }: { release: Release; best: boolean }) {
  if (r.delayed) return <span className="rounded-md bg-sky-500/12 px-1.5 py-px text-[11px] font-semibold text-sky-700 dark:text-sky-400">Delayed</span>;
  if (!r.approved) return <span className="rounded-md bg-amber-500/15 px-1.5 py-px text-[11px] font-semibold text-amber-700 dark:text-amber-400">Rejected</span>;
  if (best) return <span className="rounded-md bg-accent/15 px-1.5 py-px text-[11px] font-semibold text-accent">Best</span>;
  return null;
}

function QualityChip({ release: r }: { release: Release }) {
  return <span className="rounded-md bg-surface-2 px-1.5 py-px text-[12px] font-semibold ring-1 ring-line">{r.quality}</span>;
}

function Seeders({ release: r, withPeers = false }: { release: Release; withPeers?: boolean }) {
  if (r.protocol === "usenet") return <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">Usenet</span>;
  if (r.seeders === null) return null;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[13px] font-semibold tabular-nums ${seederTone(r.seeders)}`} title={`${r.seeders} seeders${r.leechers !== null ? `, ${r.leechers} peers` : ""}`}>
      <ArrowUpIcon className="size-3" />
      {r.seeders}
      {withPeers && r.leechers !== null && <span className="ml-1 font-normal text-muted">/ {r.leechers}</span>}
    </span>
  );
}

const nonEnglish = (r: Release) => r.languages.filter((l) => l !== "English" && l !== "Unknown");

/** One release as a two-line card, for phones and tablets. */
export function ReleaseCard({ release: r, best, expanded, onToggle, grabStateOf, onGrab, showEpisodes }: ListProps & { release: Release }) {
  const open = expanded === r.key;
  const grab = grabStateOf(r);
  const ep = showEpisodes ? episodeLabel(r) : null;
  const langs = nonEnglish(r);
  const meta = [r.indexer, formatAge(r.ageMinutes), r.leechers !== null ? `${r.leechers} peers` : null, langs.length ? langs.join(", ") : null, r.group].filter(Boolean);

  return (
    <li className={`border-b border-line last:border-0 ${open ? "bg-surface-2/40" : ""}`}>
      <div className="flex items-center gap-2 pr-3 sm:pr-4">
        <button
          type="button"
          onClick={() => onToggle(r.key)}
          aria-expanded={open}
          className="min-w-0 flex-1 py-3 pl-4 text-left transition-colors sm:pl-5"
        >
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <QualityChip release={r} />
            <span className="text-[13px] font-semibold tabular-nums">{formatBytes(r.size)}</span>
            <Seeders release={r} />
            <Score value={r.score} />
            {ep && <span className="rounded-md bg-surface-2 px-1.5 py-px text-[11px] font-semibold tabular-nums text-muted">{ep}</span>}
            <StatusTag release={r} best={best === r.key} />
          </span>
          <span className="mt-1 flex items-center gap-1 text-[13px] text-muted">
            <span className="truncate">{meta.join(" · ")}</span>
            <ChevronDown className={`size-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
          </span>
        </button>
        <GrabButton release={r} state={grab} onGrab={onGrab} />
      </div>
      {grab.state === "error" && <GrabError error={grab.error} />}
      {open && <Details release={r} className="px-4 pb-4 sm:px-5" />}
    </li>
  );
}

const COLUMNS: { key: SortKey | null; label: string; className: string }[] = [
  { key: "quality", label: "Quality", className: "w-[8.5rem]" },
  { key: "rank", label: "Release", className: "" },
  { key: null, label: "Indexer", className: "w-[9rem]" },
  { key: "size", label: "Size", className: "w-[5.5rem] text-right" },
  { key: "age", label: "Age", className: "w-[4rem] text-right" },
  { key: "seeders", label: "Peers", className: "w-[5.5rem] text-right" },
  { key: "score", label: "Score", className: "w-[4.5rem] text-right" },
  { key: null, label: "", className: "w-[7.5rem]" },
];

/** Compact sortable table for wide screens. */
export function ReleaseTable({
  releases,
  sort,
  setSort,
  best,
  expanded,
  onToggle,
  grabStateOf,
  onGrab,
  showEpisodes,
}: ListProps & { releases: Release[]; sort: { sort: SortKey; dir: SortDir }; setSort: (k: SortKey) => void }) {
  return (
    <table className="w-full table-fixed text-[13px]">
      <thead>
        <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-muted">
          {COLUMNS.map((c, i) => (
            <th key={i} scope="col" className={`py-2 font-semibold first:pl-5 last:pr-5 ${c.className}`} aria-sort={c.key && sort.sort === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
              {c.key ? (
                <button type="button" onClick={() => setSort(c.key!)} className={`inline-flex items-center gap-1 uppercase hover:text-foreground ${sort.sort === c.key ? "text-foreground" : ""}`}>
                  {c.key === "rank" && sort.sort === "rank" ? "Release · ranked" : c.label}
                  {sort.sort === c.key && <ChevronDown className={`size-3 ${sort.dir === "asc" ? "rotate-180" : ""}`} />}
                </button>
              ) : (
                c.label
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {releases.map((r) => {
          const open = expanded === r.key;
          const grab = grabStateOf(r);
          const ep = showEpisodes ? episodeLabel(r) : null;
          return (
            <Fragment key={r.key}>
              <tr onClick={() => onToggle(r.key)} className={`cursor-pointer border-b border-line align-middle transition-colors hover:bg-surface-2/50 ${open ? "bg-surface-2/40" : ""}`}>
                <td className="py-2.5 pl-5">
                  <QualityChip release={r} />
                </td>
                <td className="py-2.5 pr-3">
                  <button type="button" aria-expanded={open} onClick={(e) => (e.stopPropagation(), onToggle(r.key))} className="block w-full text-left">
                    <span className="block truncate font-medium" title={r.title}>
                      {r.title}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                      {ep && <span className="text-[11px] font-semibold tabular-nums text-muted">{ep}</span>}
                      <StatusTag release={r} best={best === r.key} />
                      {nonEnglish(r).length > 0 && <span className="text-[11px] text-muted">{nonEnglish(r).join(", ")}</span>}
                    </span>
                  </button>
                </td>
                <td className="truncate py-2.5 pr-3 text-muted">{r.indexer}</td>
                <td className="py-2.5 text-right tabular-nums">{formatBytes(r.size)}</td>
                <td className="py-2.5 text-right tabular-nums text-muted">{formatAge(r.ageMinutes)}</td>
                <td className="py-2.5 text-right">
                  <Seeders release={r} withPeers />
                </td>
                <td className="py-2.5 text-right">
                  <Score value={r.score} />
                </td>
                <td className="py-2 pl-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                  <GrabButton release={r} state={grab} onGrab={onGrab} />
                </td>
              </tr>
              {(open || grab.state === "error") && (
                <tr className="border-b border-line bg-surface-2/40">
                  <td colSpan={COLUMNS.length} className="px-5 pb-4">
                    {grab.state === "error" && <GrabError error={grab.error} className="px-0" />}
                    {open && <Details release={r} />}
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function GrabError({ error, className = "px-4 sm:px-5" }: { error: string; className?: string }) {
  return (
    <p role="alert" className={`flex items-start gap-1.5 pb-3 text-[13px] text-rose-600 dark:text-rose-400 ${className}`}>
      <AlertIcon className="mt-px size-4 shrink-0" />
      {error}
    </p>
  );
}

/** Grab: one tap for approved releases, a second "Grab anyway" tap for rejected ones. */
function GrabButton({ release: r, state, onGrab }: { release: Release; state: GrabState; onGrab: (r: Release) => void }) {
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(t);
  }, [confirming]);

  if (state.state === "sent") {
    return (
      <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-emerald-500/12 px-3 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400">
        <CheckIcon className="size-4" />
        Sent
      </span>
    );
  }
  if (state.state === "grabbing") {
    return (
      <span className="inline-flex h-9 w-[4.75rem] shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent" aria-label="Grabbing">
        <Spinner className="size-4" />
      </span>
    );
  }
  const rejected = !r.approved;
  if (confirming) {
    return (
      <button
        type="button"
        onClick={() => {
          setConfirming(false);
          onGrab(r);
        }}
        className="tap inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full bg-amber-500 px-3 text-[13px] font-semibold text-black"
      >
        Grab anyway
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => (rejected ? setConfirming(true) : onGrab(r))}
      aria-label={`Grab ${r.title}`}
      className={`tap inline-flex h-9 w-[4.75rem] shrink-0 items-center justify-center gap-1 rounded-full text-[13px] font-semibold ${
        rejected ? "text-amber-700 ring-1 ring-amber-500/50 hover:bg-amber-500/10 dark:text-amber-400" : "bg-accent text-accent-fg hover:opacity-90"
      }`}
    >
      <DownloadIcon className="size-4" />
      Grab
    </button>
  );
}

function Details({ release: r, className = "" }: { release: Release; className?: string }) {
  const ep = episodeLabel(r);
  return (
    <div className={`space-y-3 text-[13px] ${className}`}>
      <p className="break-all font-mono text-[12px] leading-relaxed text-foreground/85">{r.title}</p>

      {r.rejections.length > 0 && (
        <div className={`rounded-xl px-3 py-2.5 ${r.delayed ? "bg-sky-500/10" : "bg-amber-500/10"}`}>
          <p className={`flex items-center gap-1.5 font-semibold ${r.delayed ? "text-sky-700 dark:text-sky-400" : "text-amber-700 dark:text-amber-400"}`}>
            {r.delayed ? <ClockIcon className="size-4" /> : <AlertIcon className="size-4" />}
            {r.delayed ? "Held back for now" : "Why Sonarr rejected it"}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-foreground/80">
            {r.rejections.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {ep && (
          <>
            <dt className="text-muted">Covers</dt>
            <dd>{ep}</dd>
          </>
        )}
        <dt className="text-muted">Indexer</dt>
        <dd>{r.indexer}</dd>
        {r.group && (
          <>
            <dt className="text-muted">Group</dt>
            <dd>{r.group}</dd>
          </>
        )}
        {r.languages.length > 0 && (
          <>
            <dt className="text-muted">Language</dt>
            <dd>{r.languages.join(", ")}</dd>
          </>
        )}
        <dt className="text-muted">Score</dt>
        <dd className="tabular-nums">{r.score > 0 ? `+${r.score}` : r.score}</dd>
      </dl>

      {(r.customFormats.length > 0 || r.flags.length > 0) && (
        <ul className="flex flex-wrap gap-1.5">
          {r.flags.map((f) => (
            <li key={`f-${f}`} className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              {f}
            </li>
          ))}
          {r.customFormats.map((c) => (
            <li key={`c-${c}`} className="rounded-full px-2 py-0.5 text-[11px] font-medium text-muted ring-1 ring-line">
              {c}
            </li>
          ))}
        </ul>
      )}

      {r.infoUrl && (
        <a href={r.infoUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
          Open on {r.indexer}
          <ExternalIcon className="size-3.5" />
        </a>
      )}
    </div>
  );
}
