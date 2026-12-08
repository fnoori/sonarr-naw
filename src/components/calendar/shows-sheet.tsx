"use client";

import { useDeferredValue, useEffect, useRef, useState } from "react";
import { CheckIcon, SearchIcon, XIcon } from "../icons";

export type ShowOption = { id: number; title: string };

const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Pick which shows the calendar includes. A bottom sheet on phones, a dialog on larger screens. */
export function ShowsSheet({
  open,
  shows,
  selected,
  onChange,
  onClose,
}: {
  open: boolean;
  shows: ShowOption[];
  selected: number[];
  onChange: (ids: number[]) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const q = normalize(useDeferredValue(query).trim());

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const chosen = new Set(selected);
  const list = q ? shows.filter((s) => normalize(s.title).includes(q)) : shows;
  const toggle = (id: number) => onChange(chosen.has(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label="Choose shows"
      className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-3xl bg-surface p-0 text-foreground shadow-2xl ring-1 ring-line backdrop:bg-black/40 backdrop:backdrop-blur-sm sm:m-auto sm:max-h-[70vh] sm:max-w-md sm:rounded-3xl"
    >
      <div className="flex max-h-[inherit] flex-col pb-safe sm:pb-0">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden="true" />
        <div className="flex items-center gap-2 px-4 pb-2 pt-3">
          <h2 className="text-lg font-bold tracking-tight">Shows</h2>
          {selected.length > 0 && (
            <button type="button" onClick={() => onChange([])} className="ml-auto rounded-full px-3 py-1.5 text-sm font-medium text-accent hover:bg-surface-2">
              Show all
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`flex size-9 items-center justify-center rounded-full bg-surface-2 text-muted hover:text-foreground ${selected.length ? "" : "ml-auto"}`}
          >
            <XIcon className="size-4" />
          </button>
        </div>
        <div className="relative px-4 pb-2">
          <SearchIcon className="pointer-events-none absolute left-7 top-1/2 size-[18px] -translate-y-[calc(50%+0.25rem)] text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shows"
            aria-label="Search shows"
            className="h-10 w-full rounded-full bg-surface-2 pl-10 pr-4 text-base outline-none placeholder:text-muted focus:ring-2 focus:ring-accent/50 sm:text-sm"
          />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
          {list.map((s) => {
            const on = chosen.has(s.id);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => toggle(s.id)}
                  aria-pressed={on}
                  className="tap flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] hover:bg-surface-2"
                >
                  <span className={`flex size-5 shrink-0 items-center justify-center rounded-md ring-1 ${on ? "bg-accent text-accent-fg ring-accent" : "ring-line"}`}>
                    {on && <CheckIcon className="size-3.5" />}
                  </span>
                  <span className="truncate">{s.title}</span>
                </button>
              </li>
            );
          })}
          {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No shows match.</li>}
        </ul>
      </div>
    </dialog>
  );
}
