"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { removeSeries } from "@/app/(app)/series/[id]/actions";
import { formatBytes } from "@/lib/format";
import { AlertIcon, CheckIcon, Spinner, TrashIcon, XIcon } from "../icons";

type Props = {
  seriesId: number;
  seriesTitle: string;
  path?: string;
  fileCount: number;
  sizeOnDisk: number;
};

/** "Delete show" button at the foot of the show page; opens a confirmation sheet. */
export function DeleteSeriesButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="tap mt-10 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-surface px-4 py-3 text-[15px] font-semibold text-rose-600 ring-1 ring-line transition-colors hover:bg-rose-500/10 dark:text-rose-400"
      >
        <TrashIcon className="size-[18px]" />
        Delete show
      </button>
      <DeleteSheet open={open} onClose={() => setOpen(false)} {...props} />
    </>
  );
}

function DeleteSheet({ open, onClose, ...rest }: Props & { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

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
      aria-label={`Delete ${rest.seriesTitle}`}
      className="m-0 mt-auto max-h-sheet w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-foreground shadow-2xl ring-1 ring-line backdrop:bg-black/40 backdrop:backdrop-blur-sm sm:m-auto sm:w-[min(calc(100vw-2rem),28rem)] sm:rounded-3xl"
    >
      {open && <SheetBody onClose={onClose} {...rest} />}
    </dialog>
  );
}

function SheetBody({ onClose, seriesId, seriesTitle, path, fileCount, sizeOnDisk }: Props & { onClose: () => void }) {
  const router = useRouter();
  const [deleteFiles, setDeleteFiles] = useState(false);
  const [exclude, setExclude] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const busy = pending || done;

  const filesNote =
    fileCount > 0
      ? `Permanently removes ${fileCount} episode file${fileCount === 1 ? "" : "s"} (${formatBytes(sizeOnDisk)}) and the show's folder. This can't be undone.`
      : "Removes the show's folder from disk. This can't be undone.";

  const submit = () => {
    if (busy) return;
    setError(null);
    startTransition(async () => {
      const result = await removeSeries(seriesId, { deleteFiles, addImportListExclusion: exclude });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(true);
      router.replace("/");
      router.refresh();
    });
  };

  return (
    <form
      className="flex max-h-sheet flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden="true" />
      <header className="flex items-start gap-3 px-4 pb-3 pt-3 sm:px-5 sm:pt-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400" aria-hidden="true">
          <TrashIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-tight tracking-tight">Delete show?</h2>
          <p className="mt-0.5 truncate text-[13px] text-muted">{seriesTitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="tap -mr-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-2 text-muted hover:text-foreground disabled:cursor-default"
        >
          <XIcon className="size-4" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line px-4 py-4 sm:px-5">
        <p className="text-[15px] leading-relaxed text-foreground/85">
          The show will be removed from Sonarr. {deleteFiles ? "Its files will be deleted too." : "Its files stay on disk."}
        </p>
        {path && <p className="mt-1.5 break-all font-mono text-xs text-muted">{path}</p>}

        <div className="mt-4 space-y-2">
          <Option
            checked={deleteFiles}
            onChange={setDeleteFiles}
            disabled={busy}
            danger
            label="Also delete files"
            note={deleteFiles ? filesNote : "Off: episode files and the folder are kept."}
          />
          <Option
            checked={exclude}
            onChange={setExclude}
            disabled={busy}
            label="Don't re-add from import lists"
            note="Adds an import list exclusion so lists can't add this show back."
          />
        </div>
      </div>

      <footer className="shrink-0 border-t border-line bg-surface px-4 pb-safe pt-3 sm:px-5 sm:pb-5">
        {error && (
          <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm text-rose-700 dark:text-rose-300">
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="tap inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[0.875rem] bg-surface-2 px-5 py-2.5 font-semibold hover:bg-line/60 disabled:cursor-default disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="tap inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[0.875rem] bg-rose-600 px-5 py-2.5 font-semibold text-white transition-transform hover:bg-rose-700 active:scale-[0.98] disabled:cursor-default disabled:opacity-60"
          >
            {busy && <Spinner className="size-4" />}
            {busy ? "Deleting…" : deleteFiles ? "Delete show and files" : "Delete show"}
          </button>
        </div>
      </footer>
    </form>
  );
}

function Option({
  checked,
  onChange,
  disabled,
  danger = false,
  label,
  note,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled: boolean;
  danger?: boolean;
  label: string;
  note: string;
}) {
  const id = useId();
  const tone = danger && checked;
  return (
    <label
      htmlFor={id}
      className={`flex cursor-pointer items-start gap-3 rounded-2xl px-3.5 py-3 ring-1 transition-colors has-disabled:cursor-default ${
        tone ? "bg-rose-500/8 ring-rose-500/40" : "bg-surface-2/50 ring-line hover:bg-surface-2"
      }`}
    >
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${
          checked ? (danger ? "bg-rose-600 text-white" : "bg-accent text-accent-fg") : "bg-surface ring-1 ring-inset ring-line"
        }`}
      >
        {checked && <CheckIcon className="size-3.5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[15px] font-semibold ${tone ? "text-rose-700 dark:text-rose-300" : ""}`}>{label}</span>
        <span className={`mt-0.5 block text-[13px] leading-snug ${tone ? "text-rose-700/80 dark:text-rose-300/80" : "text-muted"}`}>{note}</span>
      </span>
    </label>
  );
}
