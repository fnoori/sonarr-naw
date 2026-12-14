"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  browseFolders,
  changeSeriesFolder,
  linkFiles,
  linkStatus,
  matchFile,
  scanSeriesFolder,
} from "@/app/(app)/series/[id]/folder-actions";
import { formatBytes } from "@/lib/format";
import { episodeCode, seasonLabel, type FolderListing, type FoundFile, type ScanResult } from "@/lib/series-folder";
import { AlertIcon, ArrowUpIcon, CheckIcon, ChevronLeft, ChevronRight, FileVideoIcon, FolderIcon, RefreshIcon, Spinner, XIcon } from "../icons";

export type PickerEpisode = { id: number; seasonNumber: number; episodeNumber: number; title: string };
type Step = "browse" | "scan";

const NO_MOVE_NOTE = "Files stay where they are. Nothing is moved, renamed, deleted or searched.";

/** The show's folder as a row on the show page, with buttons to pick a different folder or scan this one. */
export function SeriesFolderRow({
  seriesId,
  seriesTitle,
  path,
  rootFolders,
  episodes,
}: {
  seriesId: number;
  seriesTitle: string;
  path: string | undefined;
  rootFolders: string[];
  episodes: PickerEpisode[];
}) {
  const [step, setStep] = useState<Step | null>(null);

  return (
    <>
      <div className="mt-2.5 flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-4 py-3 ring-1 ring-line">
        <div className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-muted">Folder</span>
          <span className="mt-0.5 block truncate text-[15px] font-semibold" title={path}>
            {path ? lastSegment(path) : "Not set"}
          </span>
          {path && (
            <span className="mt-0.5 block truncate font-mono text-[11px] text-muted" title={path}>
              {path}
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {path && (
            <button
              type="button"
              onClick={() => setStep("scan")}
              aria-haspopup="dialog"
              className="tap min-h-9 cursor-pointer rounded-full bg-surface-2 px-3 text-sm font-medium text-foreground/85 hover:text-foreground"
            >
              Scan
            </button>
          )}
          <button
            type="button"
            onClick={() => setStep("browse")}
            aria-haspopup="dialog"
            className="tap group flex min-h-9 cursor-pointer items-center gap-1 rounded-full px-2 text-sm font-medium text-accent"
          >
            Change
            <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
      <FolderSheet
        step={step}
        setStep={setStep}
        seriesId={seriesId}
        seriesTitle={seriesTitle}
        currentPath={path}
        rootFolders={rootFolders}
        episodes={episodes}
      />
    </>
  );
}

function FolderSheet({
  step,
  setStep,
  ...rest
}: {
  step: Step | null;
  setStep: (s: Step | null) => void;
  seriesId: number;
  seriesTitle: string;
  currentPath: string | undefined;
  rootFolders: string[];
  episodes: PickerEpisode[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = step !== null;
  const close = useCallback(() => setStep(null), [setStep]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
      aria-label={step === "scan" ? "Episodes in this folder" : "Choose the show's folder"}
      className="m-0 mt-auto h-sheet max-h-none w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-foreground shadow-2xl ring-1 ring-line backdrop:bg-black/40 backdrop:backdrop-blur-sm sm:m-auto sm:h-[min(48rem,calc(100dvh-4rem))] sm:w-[min(calc(100vw-2rem),36rem)] sm:rounded-3xl"
    >
      {step === "browse" && <BrowseStep {...rest} onClose={close} onSaved={() => setStep("scan")} />}
      {step === "scan" && <ScanStep {...rest} onClose={close} onChangeFolder={() => setStep("browse")} />}
    </dialog>
  );
}

function SheetHeader({ title, subtitle, onClose, onBack }: { title: string; subtitle: string; onClose: () => void; onBack?: () => void }) {
  return (
    <>
      <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden="true" />
      <header className="flex items-start gap-3 px-4 pb-3 pt-3 sm:px-5 sm:pt-5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="tap -ml-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-2 text-muted hover:text-foreground"
          >
            <ChevronLeft className="size-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-tight tracking-tight">{title}</h2>
          <p className="mt-0.5 truncate text-[13px] text-muted">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="tap -mr-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-2 text-muted hover:text-foreground"
        >
          <XIcon className="size-4" />
        </button>
      </header>
    </>
  );
}

function ErrorNote({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm text-rose-700 dark:text-rose-300">
      <AlertIcon className="mt-0.5 size-4 shrink-0" />
      {message}
    </p>
  );
}

const lastSegment = (p: string) => p.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || p;

/** Parent folder of a path, for the "start here" shortcut. */
function parentOf(p: string): string {
  const trimmed = p.replace(/[\\/]+$/, "");
  const i = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (i < 0) return "";
  if (i === 0) return "/";
  return trimmed.slice(0, i);
}

// ---------------------------------------------------------------- Browse

function BrowseStep({
  seriesId,
  seriesTitle,
  currentPath,
  rootFolders,
  onClose,
  onSaved,
}: {
  seriesId: number;
  seriesTitle: string;
  currentPath: string | undefined;
  rootFolders: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();
  const [confirming, setConfirming] = useState(false);

  const show = useCallback((result: Awaited<ReturnType<typeof browseFolders>>) => {
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setListing(result.listing);
    setTyped(result.listing.path);
  }, []);

  const open = (path: string) => {
    setError(null);
    setConfirming(false);
    startLoading(async () => show(await browseFolders(path)));
  };

  // Start next to the show's current folder (so its siblings are one tap away), or at the top.
  useEffect(() => {
    let live = true;
    browseFolders(currentPath ? parentOf(currentPath) : "").then((r) => live && show(r));
    return () => {
      live = false;
    };
  }, [show, currentPath]);

  const here = listing?.path ?? "";
  const isCurrent = !!currentPath && here === currentPath;
  const shortcuts = useMemo(() => {
    const list: { label: string; path: string }[] = [];
    if (currentPath) list.push({ label: "Current folder", path: currentPath });
    for (const r of rootFolders) list.push({ label: lastSegment(r), path: r });
    list.push({ label: "Top level", path: "" });
    return list;
  }, [currentPath, rootFolders]);

  const save = () => {
    if (!here || saving) return;
    setError(null);
    startSaving(async () => {
      const result = await changeSeriesFolder(seriesId, here);
      if (!result.ok) {
        setError(result.error);
        setConfirming(false);
        return;
      }
      router.refresh();
      onSaved();
    });
  };

  return (
    <div className="flex h-full flex-col">
      <SheetHeader title="Choose the show's folder" subtitle={seriesTitle} onClose={onClose} />

      <form
        className="flex shrink-0 gap-2 px-4 pb-3 sm:px-5"
        onSubmit={(e) => {
          e.preventDefault();
          open(typed);
        }}
      >
        <label className="sr-only" htmlFor="folder-path">
          Folder path
        </label>
        <input
          id="folder-path"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="/path/to/the/show"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="input min-w-0 flex-1 font-mono !text-[15px] sm:!text-sm"
        />
        <button type="submit" className="tap min-h-11 shrink-0 cursor-pointer rounded-[0.875rem] bg-surface-2 px-4 text-sm font-semibold ring-1 ring-inset ring-line hover:bg-surface-2/70">
          Go
        </button>
      </form>

      <div className="scrollbar-none flex shrink-0 gap-1.5 overflow-x-auto px-4 pb-3 sm:px-5">
        {shortcuts.map((s) => (
          <button
            key={`${s.label}:${s.path}`}
            type="button"
            onClick={() => open(s.path)}
            title={s.path || "Top level"}
            className={`tap shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 ring-inset transition-colors ${
              here === s.path && listing ? "bg-accent text-accent-fg ring-accent" : "bg-surface-2 text-foreground/80 ring-line hover:text-foreground"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line" aria-busy={loading}>
        {loading && (
          <div className="absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden bg-accent/20">
            <div className="h-full w-1/3 animate-[pulse_1s_ease-in-out_infinite] bg-accent" />
          </div>
        )}
        {listing && (
          <ul className={loading ? "opacity-60 transition-opacity" : ""}>
            {listing.parent !== null && (
              <li className="border-b border-line">
                <button
                  type="button"
                  onClick={() => open(listing.parent ?? "")}
                  disabled={loading}
                  className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-[15px] font-medium text-muted transition-colors hover:bg-surface-2/60 hover:text-foreground disabled:cursor-default sm:px-5"
                >
                  <ArrowUpIcon className="size-4 shrink-0" />
                  Up one level
                </button>
              </li>
            )}
            {listing.folders.map((f) => (
              <li key={f.path} className="border-b border-line last:border-0">
                <button
                  type="button"
                  onClick={() => open(f.path)}
                  disabled={loading}
                  className="group flex min-h-12 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2/60 disabled:cursor-default sm:px-5"
                >
                  <FolderIcon className={`size-5 shrink-0 ${f.path === currentPath ? "text-accent" : "text-muted"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{f.name}</span>
                    {f.path === currentPath && <span className="block text-xs text-accent">Current folder</span>}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
            {listing.folders.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted sm:px-5">No folders inside this one.</li>}
          </ul>
        )}
        {!listing && !error && (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
            <Spinner className="size-4" /> Opening…
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-line bg-surface px-4 pb-safe pt-3 sm:px-5 sm:pb-5">
        {error && (
          <div className="mb-3">
            <ErrorNote message={error} />
          </div>
        )}
        {confirming && here ? (
          <div className="space-y-2.5">
            <p className="text-sm">
              Point <span className="font-semibold">{seriesTitle}</span> at
              <span className="mt-1 block break-all rounded-lg bg-surface-2 px-2.5 py-1.5 font-mono text-[13px]">{here}</span>
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={saving}
                className="tap min-h-11 flex-1 cursor-pointer rounded-[0.875rem] bg-surface-2 px-4 text-sm font-semibold ring-1 ring-inset ring-line disabled:cursor-default"
              >
                Cancel
              </button>
              <button type="button" onClick={save} disabled={saving} className="btn-primary tap flex-[2] cursor-pointer gap-2 disabled:cursor-default">
                {saving && <Spinner className="size-4" />}
                {saving ? "Saving…" : "Save and scan"}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => (isCurrent ? onSaved() : setConfirming(true))}
            disabled={!here || loading || !listing}
            className="btn-primary tap w-full cursor-pointer gap-2 disabled:cursor-default"
          >
            <span className="truncate">{!here ? "Open a folder to choose it" : isCurrent ? "Scan this folder" : `Use “${lastSegment(here)}”`}</span>
          </button>
        )}
        <p className="mt-2 text-center text-xs text-muted">{NO_MOVE_NOTE}</p>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------- Scan

type LinkPhase = { kind: "idle" } | { kind: "linking"; count: number } | { kind: "done"; count: number } | { kind: "failed"; message: string };

function ScanStep({
  seriesId,
  seriesTitle,
  episodes,
  onClose,
  onChangeFolder,
}: {
  seriesId: number;
  seriesTitle: string;
  episodes: PickerEpisode[];
  onClose: () => void;
  onChangeFolder: () => void;
}) {
  const router = useRouter();
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [picking, setPicking] = useState<string | null>(null);
  const [scanning, startScan] = useTransition();
  const [phase, setPhase] = useState<LinkPhase>({ kind: "idle" });

  const showScan = useCallback((result: Awaited<ReturnType<typeof scanSeriesFolder>>) => {
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setScan(result.scan);
    // Ready to link: Sonarr matched it and saw nothing wrong. Anything else waits for the user.
    setSelected(new Set(result.scan.files.filter((f) => !f.linked && f.episodes.length > 0 && f.problems.length === 0).map((f) => f.path)));
  }, []);

  const runScan = () => {
    setError(null);
    setPicking(null);
    startScan(async () => showScan(await scanSeriesFolder(seriesId)));
  };

  useEffect(() => {
    let live = true;
    scanSeriesFolder(seriesId).then((r) => live && showScan(r));
    return () => {
      live = false;
    };
  }, [showScan, seriesId]);

  const replaceFile = (file: FoundFile) => {
    setScan((s) => (s ? { ...s, files: s.files.map((f) => (f.path === file.path ? file : f)) } : s));
    if (file.episodes.length > 0) setSelected((sel) => new Set(sel).add(file.path));
    setPicking(null);
  };

  const toggle = (path: string) =>
    setSelected((sel) => {
      const next = new Set(sel);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const groups = useMemo(() => {
    const map = new Map<number | null, FoundFile[]>();
    for (const f of scan?.files ?? []) {
      const key = f.seasonNumber;
      map.set(key, [...(map.get(key) ?? []), f]);
    }
    // Files that need an episode first, then seasons in order, specials last.
    return [...map.entries()].sort(([a], [b]) => {
      if (a === null) return -1;
      if (b === null) return 1;
      if (a === 0) return 1;
      if (b === 0) return -1;
      return a - b;
    });
  }, [scan]);

  const files = scan?.files ?? [];
  const linkedCount = files.filter((f) => f.linked).length;
  const toLink = files.filter((f) => !f.linked && selected.has(f.path) && f.episodes.length > 0);
  const needsEpisode = files.filter((f) => !f.linked && f.episodes.length === 0).length;

  const link = async () => {
    if (toLink.length === 0 || phase.kind === "linking") return;
    const count = toLink.length;
    setPhase({ kind: "linking", count });
    const started = await linkFiles(
      seriesId,
      toLink.map((f) => ({ path: f.path, episodeIds: f.episodes.map((e) => e.id), details: f.details })),
    );
    if (!started.ok) {
      setPhase({ kind: "failed", message: started.error });
      return;
    }
    const deadline = Date.now() + 5 * 60_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1000));
      const status = await linkStatus(seriesId, started.commandId);
      if (!status.ok) {
        setPhase({ kind: "failed", message: status.error });
        return;
      }
      if (status.state === "done") {
        setPhase({ kind: "done", count });
        router.refresh();
        runScan();
        return;
      }
      if (status.state === "failed") {
        setPhase({ kind: "failed", message: status.message ? `Sonarr couldn't link the files: ${status.message}` : "Sonarr couldn't link the files." });
        return;
      }
    }
    setPhase({ kind: "failed", message: "Sonarr is still working on it. Check back in a minute." });
  };

  return (
    <div className="flex h-full flex-col">
      <SheetHeader title="Episodes in this folder" subtitle={seriesTitle} onClose={onClose} onBack={onChangeFolder} />

      <div className="flex shrink-0 items-center gap-2 px-4 pb-3 sm:px-5">
        <p className="min-w-0 flex-1 break-all font-mono text-[12px] leading-snug text-muted line-clamp-2" title={scan?.folder}>
          {scan?.folder ?? " "}
        </p>
        <button
          type="button"
          onClick={runScan}
          disabled={scanning || phase.kind === "linking"}
          className="tap flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-surface-2 px-3 text-sm font-medium text-foreground/85 hover:text-foreground disabled:cursor-default disabled:opacity-60"
        >
          <RefreshIcon className={`size-3.5 ${scanning ? "animate-spin" : ""}`} />
          Scan again
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line">
        {!scan && !error && (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center text-sm text-muted">
            <Spinner className="size-5" />
            Reading the folder for seasons and episodes…
          </div>
        )}
        {error && (
          <div className="space-y-3 p-4 sm:p-5">
            <ErrorNote message={error} />
            <button type="button" onClick={onChangeFolder} className="tap cursor-pointer text-sm font-medium text-accent hover:underline">
              Choose a different folder
            </button>
          </div>
        )}
        {scan && files.length === 0 && !error && (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <FileVideoIcon className="size-8 text-muted" />
            <p className="text-[15px] font-semibold">No video files in this folder</p>
            <p className="max-w-xs text-sm text-muted">Sonarr looked through this folder and every folder inside it and found no videos.</p>
            <button type="button" onClick={onChangeFolder} className="btn-primary tap mt-1 cursor-pointer">
              Choose a different folder
            </button>
          </div>
        )}
        {scan && files.length > 0 && (
          <div className={scanning ? "opacity-60 transition-opacity" : ""}>
            <p className="px-4 py-3 text-[13px] text-muted sm:px-5">
              {files.length} video file{files.length === 1 ? "" : "s"} · {linkedCount} already linked
              {needsEpisode > 0 && <span className="text-amber-600 dark:text-amber-400"> · {needsEpisode} need an episode</span>}
            </p>
            {groups.map(([season, list]) => (
              <section key={String(season)} className="border-t border-line">
                <h3 className="sticky top-0 z-[1] flex items-center gap-2 bg-surface/95 px-4 py-2 text-[12px] font-semibold uppercase tracking-wider text-muted backdrop-blur sm:px-5">
                  {seasonLabel(season)}
                  <span className="font-medium normal-case tracking-normal">
                    · {list.length} file{list.length === 1 ? "" : "s"}
                  </span>
                </h3>
                <ul>
                  {list.map((f) => (
                    <FileRow
                      key={f.path}
                      file={f}
                      checked={selected.has(f.path)}
                      onToggle={() => toggle(f.path)}
                      picking={picking === f.path}
                      onPick={() => setPicking(picking === f.path ? null : f.path)}
                      onMatched={replaceFile}
                      seriesId={seriesId}
                      episodes={episodes}
                      disabled={phase.kind === "linking"}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-line bg-surface px-4 pb-safe pt-3 sm:px-5 sm:pb-5">
        {phase.kind === "failed" && (
          <div className="mb-3">
            <ErrorNote message={phase.message} />
          </div>
        )}
        {phase.kind === "done" && (
          <p role="status" className="mb-3 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckIcon className="size-4 shrink-0" />
            Linked {phase.count} file{phase.count === 1 ? "" : "s"} to episodes.
          </p>
        )}
        <button
          type="button"
          onClick={link}
          disabled={toLink.length === 0 || phase.kind === "linking" || scanning}
          className="btn-primary tap w-full cursor-pointer gap-2 disabled:cursor-default"
        >
          {phase.kind === "linking" && <Spinner className="size-4" />}
          {phase.kind === "linking"
            ? `Linking ${phase.count} file${phase.count === 1 ? "" : "s"}…`
            : toLink.length === 0
              ? files.length > 0 && linkedCount === files.length
                ? "Everything here is linked"
                : "Select files to link"
              : `Link ${toLink.length} file${toLink.length === 1 ? "" : "s"} to episodes`}
        </button>
        <p className="mt-2 text-center text-xs text-muted">{NO_MOVE_NOTE}</p>
      </footer>
    </div>
  );
}

function FileRow({
  file,
  checked,
  onToggle,
  picking,
  onPick,
  onMatched,
  seriesId,
  episodes,
  disabled,
}: {
  file: FoundFile;
  checked: boolean;
  onToggle: () => void;
  picking: boolean;
  onPick: () => void;
  onMatched: (f: FoundFile) => void;
  seriesId: number;
  episodes: PickerEpisode[];
  disabled: boolean;
}) {
  const name = lastSegment(file.relativePath || file.path);
  const folder = file.relativePath.includes("/") || file.relativePath.includes("\\") ? file.relativePath.slice(0, file.relativePath.length - name.length - 1) : "";
  const matched = file.episodes.length > 0;
  const canSelect = !file.linked && matched;
  const what = matched
    ? file.episodes.length === 1
      ? `${episodeCode(file.episodes[0])} · ${file.episodes[0].title || "TBA"}`
      : `${episodeCode(file.episodes[0])}–E${String(file.episodes.at(-1)!.episodeNumber).padStart(2, "0")} · ${file.episodes.length} episodes`
    : null;

  return (
    <li className="border-t border-line first:border-0">
      <div className="flex items-start gap-3 px-4 py-3 sm:px-5">
        {file.linked ? (
          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" title="Already linked">
            <CheckIcon className="size-3.5" />
          </span>
        ) : (
          <input
            type="checkbox"
            checked={checked && canSelect}
            onChange={onToggle}
            disabled={!canSelect || disabled}
            aria-label={`Link ${name}`}
            className="mt-0.5 size-6 shrink-0 cursor-pointer rounded-md accent-[var(--accent)] disabled:cursor-default disabled:opacity-40"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="break-all text-[14px] font-medium leading-snug">{name}</p>
          {folder && <p className="mt-0.5 truncate text-[12px] text-muted">in {folder}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
            {what ? (
              <span className={file.linked ? "text-muted" : "font-medium"}>{what}</span>
            ) : (
              <span className="font-medium text-amber-600 dark:text-amber-400">Couldn&apos;t tell which episode</span>
            )}
            {file.quality && (
              <span className="inline-flex items-center rounded-md bg-surface-2 px-2 py-0.5 text-[11px] font-semibold leading-4 text-foreground/75 ring-1 ring-inset ring-line">
                {file.quality}
              </span>
            )}
            {file.size > 0 && <span className="text-[12px] text-muted">{formatBytes(file.size)}</span>}
            {file.linked && <span className="text-[12px] font-medium text-emerald-600 dark:text-emerald-400">Linked</span>}
          </div>
          {matched && file.problems.length > 0 && (
            <ul className="mt-1.5 space-y-0.5">
              {file.problems.map((p) => (
                <li key={p} className="flex items-start gap-1.5 text-[12px] text-amber-700 dark:text-amber-300">
                  <AlertIcon className="mt-px size-3.5 shrink-0" />
                  {p}
                </li>
              ))}
            </ul>
          )}
          {!file.linked && (
            <button
              type="button"
              onClick={onPick}
              disabled={disabled}
              aria-expanded={picking}
              className="tap mt-1.5 cursor-pointer text-[13px] font-medium text-accent hover:underline disabled:cursor-default"
            >
              {picking ? "Cancel" : matched ? "Change episode" : "Pick the episode"}
            </button>
          )}
          {picking && <EpisodePicker file={file} seriesId={seriesId} episodes={episodes} onMatched={onMatched} />}
        </div>
      </div>
    </li>
  );
}

function EpisodePicker({
  file,
  seriesId,
  episodes,
  onMatched,
}: {
  file: FoundFile;
  seriesId: number;
  episodes: PickerEpisode[];
  onMatched: (f: FoundFile) => void;
}) {
  const seasons = useMemo(() => [...new Set(episodes.map((e) => e.seasonNumber))].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b)), [episodes]);
  const [season, setSeason] = useState<number>(file.seasonNumber ?? file.episodes[0]?.seasonNumber ?? seasons.find((s) => s > 0) ?? seasons[0] ?? 1);
  const inSeason = useMemo(() => episodes.filter((e) => e.seasonNumber === season).sort((a, b) => a.episodeNumber - b.episodeNumber), [episodes, season]);
  const [first, setFirst] = useState<number | "">(file.episodes[0]?.seasonNumber === season ? file.episodes[0].id : "");
  const [last, setLast] = useState<number | "">(file.episodes.length > 1 ? file.episodes.at(-1)!.id : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ids = useMemo(() => {
    if (first === "") return [];
    const a = inSeason.findIndex((e) => e.id === first);
    const b = last === "" ? a : inSeason.findIndex((e) => e.id === last);
    if (a < 0 || b < a) return [first];
    return inSeason.slice(a, b + 1).map((e) => e.id);
  }, [first, last, inSeason]);

  const apply = () => {
    if (ids.length === 0 || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await matchFile(seriesId, file.path, ids);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onMatched(result.file);
    });
  };

  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);

  const select = "input !min-h-10 !py-2 !text-[15px] cursor-pointer";
  return (
    <div ref={box} className="mt-2 scroll-mb-4 space-y-2 rounded-xl bg-surface-2/60 p-3 ring-1 ring-inset ring-line">
      <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-2">
        <label className="min-w-0">
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">Season</span>
          <select
            className={select}
            value={season}
            onChange={(e) => {
              setSeason(Number(e.target.value));
              setFirst("");
              setLast("");
            }}
          >
            {seasons.map((s) => (
              <option key={s} value={s}>
                {s === 0 ? "Specials" : `Season ${s}`}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">Episode</span>
          <select className={select} value={first} onChange={(e) => setFirst(e.target.value === "" ? "" : Number(e.target.value))}>
            <option value="">Choose…</option>
            {inSeason.map((e) => (
              <option key={e.id} value={e.id}>
                {e.episodeNumber}. {e.title || "TBA"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {first !== "" && (
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted">Through (for files with several episodes)</span>
          <select className={select} value={last} onChange={(e) => setLast(e.target.value === "" ? "" : Number(e.target.value))}>
            <option value="">Just this episode</option>
            {inSeason
              .filter((e) => e.episodeNumber > (inSeason.find((x) => x.id === first)?.episodeNumber ?? 0))
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.episodeNumber}. {e.title || "TBA"}
                </option>
              ))}
          </select>
        </label>
      )}
      {error && <ErrorNote message={error} />}
      <button type="button" onClick={apply} disabled={ids.length === 0 || pending} className="btn-primary tap !min-h-10 w-full cursor-pointer gap-2 !py-2 text-sm disabled:cursor-default">
        {pending && <Spinner className="size-4" />}
        {pending ? "Checking…" : ids.length > 1 ? `Use these ${ids.length} episodes` : "Use this episode"}
      </button>
    </div>
  );
}
