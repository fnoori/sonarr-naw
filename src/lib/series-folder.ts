// Shared by the show page's folder picker and its server actions. No server-only code here.

export type FolderEntry = { name: string; path: string };

export type FolderListing = {
  /** The folder being listed; "" for the top level (drives, or "/"). */
  path: string;
  /** The folder above, or null at the top. */
  parent: string | null;
  folders: FolderEntry[];
};

export type FoundEpisode = { id: number; seasonNumber: number; episodeNumber: number; title: string };

/** One video file in the show's folder, as the scan sees it. */
export type FoundFile = {
  path: string;
  /** Path inside the show's folder, like "Season 1/Show.S01E01.mkv". */
  relativePath: string;
  size: number;
  /** Already linked to these episodes in Sonarr. */
  linked: boolean;
  seasonNumber: number | null;
  episodes: FoundEpisode[];
  quality: string | null;
  /** Why Sonarr wouldn't link it on its own (advice only; the user can still link it). */
  problems: string[];
  /** Sonarr's own details for the file, sent back unchanged when linking. */
  details: {
    quality: unknown;
    languages: unknown;
    releaseGroup: string;
    indexerFlags: number;
    releaseType: string;
  };
};

export type ScanResult = {
  folder: string;
  files: FoundFile[];
};

/** Drops trailing slashes, but keeps a bare root such as "/" or "C:\". */
export function trimFolder(path: string): string {
  const trimmed = path.trim();
  const stripped = trimmed.replace(/[\\/]+$/, "");
  if (stripped === "") return trimmed.startsWith("\\") ? trimmed : "/";
  if (/^[A-Za-z]:$/.test(stripped)) return `${stripped}\\`;
  return stripped;
}

/** An absolute path on Linux, macOS or Windows (drive or network share). */
export function isAbsoluteFolder(path: string): boolean {
  return path.startsWith("/") || /^[A-Za-z]:[\\/]/.test(path) || path.startsWith("\\\\");
}

function sameCase(path: string): boolean {
  // Windows paths compare without case, like Sonarr does.
  return !(/^[A-Za-z]:[\\/]/.test(path) || path.startsWith("\\\\"));
}

/** True when file is somewhere inside folder (not the folder itself). */
export function isInsideFolder(folder: string, file: string): boolean {
  const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "");
  let f = norm(folder);
  let p = norm(file);
  if (!sameCase(folder)) {
    f = f.toLowerCase();
    p = p.toLowerCase();
  }
  if (p.split("/").includes("..")) return false;
  return f !== "" && p.startsWith(`${f}/`) && p.length > f.length + 1;
}

/** "Season 2", "Specials", or "Season unknown". */
export function seasonLabel(n: number | null): string {
  if (n === null) return "Couldn't tell the season";
  return n === 0 ? "Specials" : `Season ${n}`;
}

export function episodeCode(e: { seasonNumber: number; episodeNumber: number }): string {
  return `S${String(e.seasonNumber).padStart(2, "0")}E${String(e.episodeNumber).padStart(2, "0")}`;
}
