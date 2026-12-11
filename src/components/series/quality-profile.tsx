"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { changeQualityProfile } from "@/app/(app)/series/[id]/actions";
import type { SonarrQualityProfile } from "@/lib/sonarr/types";
import { AlertIcon, CheckIcon, ChevronRight, Spinner, XIcon } from "../icons";

/** The show's quality profile as a tappable row; opens a picker to change it. */
export function QualityProfileRow({
  seriesId,
  seriesTitle,
  currentId,
  profiles,
}: {
  seriesId: number;
  seriesTitle: string;
  currentId: number | undefined;
  profiles: SonarrQualityProfile[];
}) {
  const [open, setOpen] = useState(false);
  const current = profiles.find((p) => p.id === currentId);
  const canChange = profiles.length > 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={!canChange}
        aria-haspopup="dialog"
        className="tap group mt-2.5 flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left ring-1 ring-line hover:bg-surface-2/60 disabled:cursor-default disabled:hover:bg-surface"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium uppercase tracking-wider text-muted">Quality profile</span>
          <span className="mt-0.5 block truncate text-[15px] font-semibold">{current?.name ?? (canChange ? "Not set" : "Unavailable")}</span>
        </span>
        {canChange && (
          <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-accent">
            Change
            <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        )}
      </button>
      <ProfileSheet
        open={open}
        onClose={() => setOpen(false)}
        seriesId={seriesId}
        seriesTitle={seriesTitle}
        currentId={currentId}
        profiles={profiles}
      />
    </>
  );
}

function ProfileSheet({
  open,
  onClose,
  ...rest
}: {
  open: boolean;
  onClose: () => void;
  seriesId: number;
  seriesTitle: string;
  currentId: number | undefined;
  profiles: SonarrQualityProfile[];
}) {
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
      aria-label="Change quality profile"
      className="m-0 mt-auto max-h-sheet w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-foreground shadow-2xl ring-1 ring-line backdrop:bg-black/40 backdrop:backdrop-blur-sm sm:m-auto sm:w-[min(calc(100vw-2rem),28rem)] sm:rounded-3xl"
    >
      {open && <SheetBody onClose={onClose} {...rest} />}
    </dialog>
  );
}

function SheetBody({
  onClose,
  seriesId,
  seriesTitle,
  currentId,
  profiles,
}: {
  onClose: () => void;
  seriesId: number;
  seriesTitle: string;
  currentId: number | undefined;
  profiles: SonarrQualityProfile[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<number | undefined>(currentId);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const changed = selected !== undefined && selected !== currentId;

  const save = () => {
    if (!changed || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await changeQualityProfile(seriesId, selected);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
      onClose();
    });
  };

  return (
    <form
      className="flex max-h-sheet flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" aria-hidden="true" />
      <header className="flex items-start gap-3 px-4 pb-3 pt-3 sm:px-5 sm:pt-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold leading-tight tracking-tight">Quality profile</h2>
          <p className="mt-0.5 truncate text-[13px] text-muted">{seriesTitle}</p>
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

      <div role="radiogroup" aria-label="Quality profiles" className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line">
        {profiles.map((p) => {
          const on = p.id === selected;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setSelected(p.id)}
              disabled={pending}
              className="flex min-h-13 w-full cursor-pointer items-center gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-0 hover:bg-surface-2/60 disabled:cursor-default sm:px-5"
            >
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-[15px] ${on ? "font-semibold" : "font-medium"}`}>{p.name}</span>
                {p.id === currentId && <span className="block text-xs text-muted">Current</span>}
              </span>
              <span
                aria-hidden="true"
                className={`flex size-6 shrink-0 items-center justify-center rounded-full transition-colors ${on ? "bg-accent text-accent-fg" : "ring-1 ring-inset ring-line"}`}
              >
                {on && <CheckIcon className="size-3.5" />}
              </span>
            </button>
          );
        })}
      </div>

      <footer className="shrink-0 border-t border-line bg-surface px-4 pb-safe pt-3 sm:px-5 sm:pb-5">
        {error && (
          <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm text-rose-700 dark:text-rose-300">
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
        <button type="submit" disabled={!changed || pending} className="btn-primary tap w-full cursor-pointer gap-2 disabled:cursor-default">
          {pending && <Spinner className="size-4" />}
          {pending ? "Saving…" : "Save"}
        </button>
        <p className="mt-2 text-center text-xs text-muted">Changing the profile doesn&apos;t search for or replace any episodes.</p>
      </footer>
    </form>
  );
}
