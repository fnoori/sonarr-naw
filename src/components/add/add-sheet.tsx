"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { addSeries } from "@/app/(app)/add/actions";
import { joinPath, MONITOR_OPTIONS, SERIES_TYPES, type LookupResult, type MonitorOption } from "@/lib/add-series";
import { formatBytes } from "@/lib/format";
import type { SeriesType } from "@/lib/sonarr/types";
import { AlertIcon, CheckIcon, ChevronDown, PlusIcon, Spinner, XIcon } from "../icons";
import { Poster } from "../poster";
import { StatusBadge } from "../status-badge";
import type { AddFormData } from "./add-shows";

const PREFS_KEY = "sonarr-naw:add-defaults";

type Prefs = {
  rootFolderPath: string;
  qualityProfileId: number;
  monitor: MonitorOption;
  monitorNewItems: "all" | "none";
  seriesType: SeriesType;
  seasonFolder: boolean;
  tagIds: number[];
};

/** The last choices made here, checked against what Sonarr has now. */
function loadPrefs(data: AddFormData): Prefs {
  let saved: Partial<Prefs> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null) ?? {};
  } catch {
    // Nothing saved or storage blocked.
  }
  const root = data.rootFolders.find((f) => f.path === saved.rootFolderPath) ?? data.rootFolders.find((f) => f.accessible) ?? data.rootFolders[0];
  const profile = data.profiles.find((p) => p.id === saved.qualityProfileId) ?? data.profiles[0];
  return {
    rootFolderPath: root?.path ?? "",
    qualityProfileId: profile?.id ?? 0,
    monitor: MONITOR_OPTIONS.some((o) => o.id === saved.monitor) ? saved.monitor! : "all",
    monitorNewItems: saved.monitorNewItems === "none" ? "none" : "all",
    seriesType: SERIES_TYPES.some((t) => t.id === saved.seriesType) ? saved.seriesType! : "standard",
    seasonFolder: saved.seasonFolder !== false,
    tagIds: Array.isArray(saved.tagIds) ? saved.tagIds.filter((id) => data.tags.some((t) => t.id === id)) : [],
  };
}

function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // Not remembered; fine.
  }
}

/** The add form: a bottom sheet on phones, a side panel on larger screens. */
export function AddSheet({ show, data, onClose }: { show: LookupResult | null; data: AddFormData; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = show !== null;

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
      aria-label={show ? `Add ${show.title}` : "Add show"}
      className="m-0 mt-auto max-h-sheet w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-foreground shadow-2xl ring-1 ring-line backdrop:bg-black/40 backdrop:backdrop-blur-sm sm:ml-auto sm:mr-0 sm:mt-0 sm:h-dvh sm:max-h-none sm:w-[min(100vw,32rem)] sm:rounded-none sm:rounded-l-3xl"
    >
      {show && <SheetBody key={show.tvdbId} show={show} data={data} onClose={onClose} />}
    </dialog>
  );
}

function SheetBody({ show, data, onClose }: { show: LookupResult; data: AddFormData; onClose: () => void }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<Prefs>(() => {
    const p = loadPrefs(data);
    // Sonarr knows when a show is anime or daily; use that over the last choice.
    return show.seriesType !== "standard" ? { ...p, seriesType: show.seriesType } : p;
  });
  const [newTags, setNewTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [added, setAdded] = useState(false);

  const set = <K extends keyof Prefs>(key: K, value: Prefs[K]) => setPrefs((p) => ({ ...p, [key]: value }));
  const monitorHelp = MONITOR_OPTIONS.find((o) => o.id === prefs.monitor)?.help;
  const typeHelp = SERIES_TYPES.find((t) => t.id === prefs.seriesType)?.help;
  const canAdd = Boolean(prefs.rootFolderPath && prefs.qualityProfileId);
  const busy = pending || added;

  const submit = () => {
    if (!canAdd || busy) return;
    setError(null);
    startTransition(async () => {
      const result = await addSeries({ tvdbId: show.tvdbId, ...prefs, newTags });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      savePrefs(prefs);
      setAdded(true);
      router.push(`/series/${result.id}`);
    });
  };

  const meta = [show.year || null, show.network, show.seasonCount ? `${show.seasonCount} season${show.seasonCount === 1 ? "" : "s"}` : null, show.runtime ? `${show.runtime} min` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <form
      className="flex h-full max-h-sheet flex-col sm:max-h-none"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden="true" />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <header className="flex gap-4 px-4 pb-4 pt-3 sm:px-5 sm:pt-5">
          <Poster src={show.poster.src} fallback={show.poster.fallback} title={show.title} eager className="w-20 shrink-0 rounded-lg sm:w-24" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h2 className="min-w-0 flex-1 text-lg font-bold leading-tight tracking-tight sm:text-xl">{show.title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="tap -mr-1 -mt-1 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted hover:text-foreground"
              >
                <XIcon className="size-4" />
              </button>
            </div>
            <p className="mt-1 text-[13px] text-muted">{meta}</p>
            <StatusBadge status={show.status} className="mt-1 text-muted" />
            {show.genres.length > 0 && <p className="mt-1 truncate text-[13px] text-muted">{show.genres.slice(0, 3).join(", ")}</p>}
          </div>
        </header>
        {show.overview && <Overview text={show.overview} />}

        <div className="space-y-5 border-t border-line px-4 py-5 sm:px-5">
          <Field label="Root folder" help={prefs.rootFolderPath ? <span className="break-all">{joinPath(prefs.rootFolderPath, show.folder)}</span> : null}>
            {(id) => (
              <Select id={id} value={prefs.rootFolderPath} onChange={(v) => set("rootFolderPath", v)}>
                {data.rootFolders.map((f) => (
                  <option key={f.path} value={f.path}>
                    {f.path}
                    {f.freeSpace != null ? ` (${formatBytes(f.freeSpace)} free)` : ""}
                    {f.accessible ? "" : " (unavailable)"}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Monitor" help={monitorHelp}>
            {(id) => (
              <Select id={id} value={prefs.monitor} onChange={(v) => set("monitor", v as MonitorOption)}>
                {MONITOR_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="New seasons" help={prefs.monitorNewItems === "all" ? "Seasons added later are monitored." : "Seasons added later are not monitored."}>
            {() => (
              <Segmented
                label="Monitor new seasons"
                value={prefs.monitorNewItems}
                onChange={(v) => set("monitorNewItems", v)}
                options={[
                  { id: "all", label: "Monitor" },
                  { id: "none", label: "Don't monitor" },
                ]}
              />
            )}
          </Field>

          <Field label="Quality profile">
            {(id) => (
              <Select id={id} value={String(prefs.qualityProfileId)} onChange={(v) => set("qualityProfileId", Number(v))}>
                {data.profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Series type" help={typeHelp}>
            {() => <Segmented label="Series type" value={prefs.seriesType} onChange={(v) => set("seriesType", v)} options={SERIES_TYPES} />}
          </Field>

          <label className="flex cursor-pointer items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Season folders</span>
              <span className="mt-0.5 block text-[13px] text-muted">Put each season in its own folder.</span>
            </span>
            <Switch checked={prefs.seasonFolder} onChange={(v) => set("seasonFolder", v)} />
          </label>

          <Tags data={data} selected={prefs.tagIds} onToggle={(id) => set("tagIds", prefs.tagIds.includes(id) ? prefs.tagIds.filter((x) => x !== id) : [...prefs.tagIds, id])} newTags={newTags} setNewTags={setNewTags} />
        </div>
      </div>

      <footer className="shrink-0 border-t border-line bg-surface px-4 pb-safe pt-3 sm:px-5 sm:pb-5">
        {error && (
          <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm text-rose-700 dark:text-rose-300">
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
        <button type="submit" disabled={!canAdd || busy} className="btn-primary tap w-full gap-2">
          {busy ? <Spinner className="size-4" /> : <PlusIcon className="size-4" />}
          {added ? "Added, opening…" : pending ? "Adding…" : "Add show"}
        </button>
        <p className="mt-2 text-center text-xs text-muted">Adding never searches for episodes. Use interactive search on the show page.</p>
      </footer>
    </form>
  );
}

function Overview({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 220;
  return (
    <div className="px-4 pb-4 sm:px-5">
      <p className={`text-sm leading-relaxed text-foreground/80 ${!open && long ? "line-clamp-3" : ""}`}>{text}</p>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-[13px] font-semibold text-accent">
          {open ? "Less" : "More"}
        </button>
      )}
    </div>
  );
}

function Field({ label, help, children }: { label: string; help?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      {children(id)}
      {help && <p className="mt-1.5 text-[13px] text-muted">{help}</p>}
    </div>
  );
}

function Select({ id, value, onChange, children }: { id: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <div className="relative">
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="input cursor-pointer appearance-none pr-10">
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </div>
  );
}

function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly { id: T; label: string }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-[0.875rem] bg-surface-2 p-1">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={`tap h-9 min-w-0 flex-1 truncate rounded-[0.625rem] px-2 text-sm font-semibold ${on ? "bg-surface text-foreground shadow-sm ring-1 ring-line" : "text-muted hover:text-foreground"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <span className="relative inline-flex shrink-0">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer absolute inset-0 cursor-pointer opacity-0" />
      <span className="h-7 w-12 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50" aria-hidden="true" />
      <span className="pointer-events-none absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" aria-hidden="true" />
    </span>
  );
}

function Tags({
  data,
  selected,
  onToggle,
  newTags,
  setNewTags,
}: {
  data: AddFormData;
  selected: number[];
  onToggle: (id: number) => void;
  newTags: string[];
  setNewTags: (t: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const inputId = useId();
  const addDraft = () => {
    const label = draft.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    setDraft("");
    if (!label) return;
    const existing = data.tags.find((t) => t.label.toLowerCase() === label);
    if (existing) {
      if (!selected.includes(existing.id)) onToggle(existing.id);
    } else if (!newTags.includes(label)) setNewTags([...newTags, label]);
  };

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold">
        Tags
      </label>
      {(data.tags.length > 0 || newTags.length > 0) && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {data.tags.map((t) => {
            const on = selected.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onToggle(t.id)}
                aria-pressed={on}
                className={`tap flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold ring-1 ${on ? "bg-accent text-accent-fg ring-accent" : "ring-line hover:bg-surface-2"}`}
              >
                {on && <CheckIcon className="size-3.5" />}
                {t.label}
              </button>
            );
          })}
          {newTags.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setNewTags(newTags.filter((x) => x !== t))}
              aria-label={`Remove new tag ${t}`}
              className="tap flex h-8 items-center gap-1 rounded-full bg-accent px-3 text-[13px] font-semibold text-accent-fg ring-1 ring-accent"
            >
              {t}
              <span className="text-[10px] font-bold uppercase opacity-70">new</span>
              <XIcon className="size-3.5" />
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input
          id={inputId}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addDraft();
            }
          }}
          placeholder={data.tags.length ? "New tag" : "Add a tag"}
          autoCapitalize="none"
          autoCorrect="off"
          className="input min-w-0 flex-1"
        />
        <button type="button" onClick={addDraft} disabled={!draft.trim()} className="tap shrink-0 rounded-[0.875rem] bg-surface-2 px-4 text-sm font-semibold hover:bg-line disabled:opacity-50">
          Add tag
        </button>
      </div>
    </div>
  );
}
