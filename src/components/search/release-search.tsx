"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { SearchIcon } from "../icons";
import { ReleaseSheet } from "./release-sheet";
import type { SearchTarget } from "./use-release-search";

const OpenSearch = createContext<((t: SearchTarget) => void) | null>(null);

/** Owns the one interactive search sheet on a page; buttons below it open it for an episode or a season. */
export function ReleaseSearchProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [target, setTarget] = useState<SearchTarget | null>(null);
  const grabbed = useRef(false);

  const close = useCallback(() => {
    setTarget(null);
    // Something was sent to the download client: refresh so the episode shows as downloading.
    if (grabbed.current) {
      grabbed.current = false;
      router.refresh();
    }
  }, [router]);

  return (
    <OpenSearch.Provider value={setTarget}>
      {children}
      <ReleaseSheet target={target} onClose={close} onGrabbed={() => (grabbed.current = true)} />
    </OpenSearch.Provider>
  );
}

function useOpenSearch() {
  const open = useContext(OpenSearch);
  if (!open) throw new Error("Search buttons must be inside ReleaseSearchProvider");
  return open;
}

/** Magnifier button at the end of an episode row. Sits inside a <summary>, so it must not toggle it. */
export function EpisodeSearchButton({ episodeId, title, subtitle }: { episodeId: number; title: string; subtitle?: string }) {
  const open = useOpenSearch();
  const onClick = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    open({ kind: "episode", episodeId, title, subtitle });
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Search releases for ${title}`}
      title="Interactive search"
      className="tap -my-1.5 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground sm:size-9"
    >
      <SearchIcon className="size-[18px]" />
    </button>
  );
}

export function SeasonSearchButton({ seriesId, seasonNumber, title, subtitle }: { seriesId: number; seasonNumber: number; title: string; subtitle?: string }) {
  const open = useOpenSearch();
  return (
    <button
      type="button"
      onClick={() => open({ kind: "season", seriesId, seasonNumber, title, subtitle })}
      className="tap inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3.5 text-[13px] font-semibold hover:bg-accent/15 hover:text-accent"
    >
      <SearchIcon className="size-4" />
      Search season
    </button>
  );
}
