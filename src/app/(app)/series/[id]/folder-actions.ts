"use server";

import { revalidatePath } from "next/cache";
import {
  browseFileSystem,
  findConnection,
  getCommand,
  getEpisodes,
  getSeries,
  getSeriesFolderFiles,
  getVideoFiles,
  matchFiles,
  setSeriesPath,
  SonarrError,
  startCommand,
  type Connection,
  type LinkFile,
} from "@/lib/sonarr/client";
import type { SonarrManualImportItem, SonarrSeries } from "@/lib/sonarr/types";
import {
  isAbsoluteFolder,
  isInsideFolder,
  trimFolder,
  type FolderListing,
  type FoundFile,
  type ScanResult,
} from "@/lib/series-folder";

type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

const posInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;
const okPath = (p: unknown): p is string => typeof p === "string" && p.length <= 1024 && !p.includes("\0");
const SIGNED_OUT = { ok: false as const, error: "You're signed out. Sign in again and retry." };

/** Runs fn with the signed-in connection, turning Sonarr errors into messages. */
async function withConn<T>(fn: (conn: Connection) => Promise<Result<T>>): Promise<Result<T>> {
  const conn = await findConnection();
  if (!conn) return SIGNED_OUT;
  try {
    return await fn(conn);
  } catch (err) {
    if (err instanceof SonarrError) return { ok: false, error: err.message };
    throw err;
  }
}

/**
 * Lists the folders inside one folder on the Sonarr machine. Everything goes through Sonarr's own
 * folder API, server-side, and only for someone signed in; this app never reads its own disk.
 */
export async function browseFolders(path: string): Promise<Result<{ listing: FolderListing }>> {
  if (!okPath(path)) return { ok: false, error: "Invalid folder." };
  const wanted = path.trim() === "" ? "" : trimFolder(path);
  if (wanted !== "" && !isAbsoluteFolder(wanted)) return { ok: false, error: "Enter a full path, starting with / (or a drive letter on Windows)." };
  return withConn(async (conn) => {
    const listing = await browseFileSystem(conn, wanted);
    const folders = listing.directories
      .filter((d) => d.type !== "file" && typeof d.path === "string")
      .map((d) => ({ name: d.name || d.path, path: trimFolder(d.path) }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    const parent = listing.parent ? trimFolder(listing.parent) : wanted === "" ? null : "";
    return { ok: true, listing: { path: wanted, parent: parent === wanted ? "" : parent, folders } };
  });
}

/** Points the show at a folder the user picked. Only the path changes: nothing is moved, and nothing is searched. */
export async function changeSeriesFolder(seriesId: number, path: string): Promise<Result<{ folder: string }>> {
  if (!posInt(seriesId) || !okPath(path)) return { ok: false, error: "Invalid request." };
  const folder = trimFolder(path);
  if (!isAbsoluteFolder(folder)) return { ok: false, error: "Pick a folder first." };
  return withConn(async (conn) => {
    await setSeriesPath(conn, seriesId, folder);
    revalidatePath(`/series/${seriesId}`);
    return { ok: true, folder };
  });
}

function problems(item: SonarrManualImportItem): string[] {
  return (item.rejections ?? [])
    .map((r) => (typeof r === "string" ? r : r?.reason ?? ""))
    .filter((r) => r !== "");
}

function toFound(item: SonarrManualImportItem, folder: string, linked: boolean): FoundFile {
  const quality = item.quality?.quality?.name;
  const episodes = (item.episodes ?? [])
    .map((e) => ({ id: e.id, seasonNumber: e.seasonNumber, episodeNumber: e.episodeNumber, title: e.title ?? "" }))
    .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);
  const rel = item.relativePath && !item.relativePath.startsWith("/") ? item.relativePath : item.path.slice(folder.length).replace(/^[\\/]+/, "");
  return {
    path: item.path,
    relativePath: rel,
    size: item.size ?? 0,
    linked,
    seasonNumber: item.seasonNumber ?? episodes[0]?.seasonNumber ?? null,
    episodes,
    quality: quality && quality !== "Unknown" ? quality : null,
    problems: linked ? [] : problems(item),
    details: {
      quality: item.quality ?? { quality: { id: 0, name: "Unknown" }, revision: { version: 1, real: 0, isRepack: false } },
      languages: item.languages ?? [{ id: 0, name: "Unknown" }],
      releaseGroup: item.releaseGroup ?? "",
      indexerFlags: item.indexerFlags ?? 0,
      releaseType: item.releaseType ?? "unknown",
    },
  };
}

const norm = (p: string) => p.replace(/\\/g, "/");

async function seriesWithFolder(conn: Connection, seriesId: number): Promise<SonarrSeries & { path: string }> {
  const series = await getSeries(conn, seriesId);
  if (!series) throw new SonarrError("That show is no longer in Sonarr.", 404);
  if (!series.path) throw new SonarrError("This show has no folder yet. Pick one first.", 400);
  return series as SonarrSeries & { path: string };
}

/**
 * Reads the show's folder: which video files are already linked to episodes, and which season and episodes
 * Sonarr thinks the others are. Read-only: nothing is linked until the user confirms.
 */
export async function scanSeriesFolder(seriesId: number): Promise<Result<{ scan: ScanResult }>> {
  if (!posInt(seriesId)) return { ok: false, error: "Invalid request." };
  return withConn(async (conn) => {
    const series = await seriesWithFolder(conn, seriesId);
    const onDisk = await getVideoFiles(conn, series.path);
    if (onDisk.length === 0) return { ok: true, scan: { folder: series.path, files: [] } };

    const exists = new Set(onDisk.map((f) => norm(f.path)));
    const items = await getSeriesFolderFiles(conn, seriesId);
    // Sonarr also lists files it linked before the folder changed; keep only ones that are really here.
    const linked = items.filter((i) => i.episodeFileId && exists.has(norm(i.path)));
    const linkedPaths = new Set(linked.map((i) => norm(i.path)));
    const unlinked = onDisk.map((f) => f.path).filter((p) => !linkedPaths.has(norm(p)) && isInsideFolder(series.path, p));

    const matched: SonarrManualImportItem[] = [];
    for (let i = 0; i < unlinked.length; i += 40) {
      matched.push(...(await matchFiles(conn, unlinked.slice(i, i + 40).map((path) => ({ path, seriesId })))));
    }
    const files = [...linked.map((i) => toFound(i, series.path, true)), ...matched.map((i) => toFound(i, series.path, false))];
    files.sort((a, b) => a.relativePath.localeCompare(b.relativePath, undefined, { numeric: true, sensitivity: "base" }));
    return { ok: true, scan: { folder: series.path, files } };
  });
}

async function checkEpisodes(conn: Connection, seriesId: number, episodeIds: number[]): Promise<boolean> {
  if (episodeIds.length === 0) return true;
  const ids = new Set((await getEpisodes(conn, seriesId)).map((e) => e.id));
  return episodeIds.every((id) => ids.has(id));
}

/** Checks one file against episodes the user picked, so Sonarr can read its quality. Read-only. */
export async function matchFile(seriesId: number, path: string, episodeIds: number[]): Promise<Result<{ file: FoundFile }>> {
  if (!posInt(seriesId) || !okPath(path) || !Array.isArray(episodeIds) || !episodeIds.every(posInt) || episodeIds.length > 50) {
    return { ok: false, error: "Invalid request." };
  }
  return withConn<{ file: FoundFile }>(async (conn) => {
    const series = await seriesWithFolder(conn, seriesId);
    if (!isInsideFolder(series.path, path)) return { ok: false, error: "That file isn't in the show's folder." };
    if (!(await checkEpisodes(conn, seriesId, episodeIds))) return { ok: false, error: "Those episodes aren't part of this show." };
    const [item] = await matchFiles(conn, [{ path, seriesId, episodeIds }]);
    if (!item) return { ok: false, error: "Sonarr couldn't read that file." };
    return { ok: true, file: toFound(item, series.path, false) };
  });
}

export type LinkRequest = { path: string; episodeIds: number[]; details: FoundFile["details"] };

/**
 * Links files to episodes with Sonarr's manual import. Every file must already be inside the show's folder,
 * where Sonarr records it in place: nothing is moved, renamed or copied, and nothing is searched.
 */
export async function linkFiles(seriesId: number, files: LinkRequest[]): Promise<Result<{ commandId: number }>> {
  if (!posInt(seriesId) || !Array.isArray(files) || files.length === 0 || files.length > 2000) return { ok: false, error: "Invalid request." };
  for (const f of files) {
    if (!f || !okPath(f.path) || !Array.isArray(f.episodeIds) || f.episodeIds.length === 0 || !f.episodeIds.every(posInt)) {
      return { ok: false, error: "Every file needs an episode." };
    }
  }
  return withConn<{ commandId: number }>(async (conn) => {
    const series = await seriesWithFolder(conn, seriesId);
    if (files.some((f) => !isInsideFolder(series.path, f.path))) return { ok: false, error: "Only files inside the show's folder can be linked." };
    if (!(await checkEpisodes(conn, seriesId, files.flatMap((f) => f.episodeIds)))) return { ok: false, error: "Some of those episodes aren't part of this show." };

    const payload: LinkFile[] = files.map((f) => {
      const d = f.details ?? ({} as LinkRequest["details"]);
      return {
        path: f.path,
        seriesId,
        episodeIds: f.episodeIds,
        quality: d.quality && typeof d.quality === "object" ? d.quality : { quality: { id: 0 }, revision: { version: 1, real: 0 } },
        languages: Array.isArray(d.languages) ? d.languages : [{ id: 0, name: "Unknown" }],
        releaseGroup: typeof d.releaseGroup === "string" ? d.releaseGroup.slice(0, 200) : "",
        indexerFlags: Number.isInteger(d.indexerFlags) ? d.indexerFlags : 0,
        releaseType: typeof d.releaseType === "string" ? d.releaseType : "unknown",
      };
    });
    const command = await startCommand(conn, { name: "ManualImport", files: payload, importMode: "copy" });
    return { ok: true, commandId: command.id };
  });
}

export type CommandState = "running" | "done" | "failed";

/** How a linking job is going. */
export async function linkStatus(seriesId: number, commandId: number): Promise<Result<{ state: CommandState; message?: string }>> {
  if (!posInt(seriesId) || !posInt(commandId)) return { ok: false, error: "Invalid request." };
  return withConn<{ state: CommandState; message?: string }>(async (conn) => {
    const cmd = await getCommand(conn, commandId);
    if (cmd.name !== "ManualImport") return { ok: false, error: "Invalid request." };
    const state: CommandState = cmd.status === "completed" ? "done" : cmd.status === "queued" || cmd.status === "started" ? "running" : "failed";
    if (state === "done") revalidatePath(`/series/${seriesId}`);
    return { ok: true, state, message: cmd.message };
  });
}
