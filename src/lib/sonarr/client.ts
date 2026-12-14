import "server-only";
import { existsSync } from "node:fs";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { envConnection } from "../config";
import { isPublicRequest } from "../request";
import { readSession } from "../session";
import type {
  SeriesType,
  SonarrCalendarEpisode,
  SonarrCommand,
  SonarrEpisode,
  SonarrFileSystemListing,
  SonarrManualImportItem,
  SonarrLookupSeries,
  SonarrQualityProfile,
  SonarrQueueItem,
  SonarrRelease,
  SonarrRootFolder,
  SonarrSeries,
  SonarrSystemStatus,
  SonarrTag,
} from "./types";

export type Connection = {
  url: string;
  apiKey: string;
  /** "env" when set by container environment variables, "session" when signed in. */
  source: "env" | "session";
};

export class SonarrError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "SonarrError";
  }
}

function allowPublicWithoutSignIn(): boolean {
  return process.env.ALLOW_PUBLIC_WITHOUT_SIGN_IN === "true";
}

/** The active connection, or null when the user has not signed in. */
export async function findConnection(): Promise<Connection | null> {
  // Reading the session checks its expiry against the clock, so this must run per request.
  await io();
  const env = envConnection();
  // SONARR_API_KEY skips sign-in only on the home network. Visitors through Cloudflare
  // (such as a Cloudflare Tunnel) always have to sign in.
  if (env && (allowPublicWithoutSignIn() || !(await isPublicRequest()))) return { ...env, source: "env" };
  const session = await readSession();
  if (session) return { ...session, source: "session" };
  return null;
}

/** The active connection; sends the user to /login if there is none. */
export async function requireConnection(): Promise<Connection> {
  const conn = await findConnection();
  if (!conn) redirect("/login");
  return conn;
}

const inDocker = existsSync("/.dockerenv");

function isLoopback(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "::1" || host === "[::1]" || host.startsWith("127.");
  } catch {
    return false;
  }
}

/** Turns a failed fetch into a message that says what went wrong and how to fix it. */
export function describeConnectError(url: string, err: unknown): string {
  const cause = (err as { cause?: { code?: string } })?.cause;
  const code = cause?.code ?? (err as { code?: string })?.code;
  const name = err instanceof Error ? err.name : "";

  if (inDocker && isLoopback(url)) {
    return `Couldn't reach ${url}. This app runs inside Docker, where "localhost" means the container itself, not the machine running Docker. Use http://host.docker.internal:8989 if Sonarr runs on the same machine, or that machine's network IP (for example http://192.168.1.50:8989).`;
  }
  if (name === "TimeoutError" || code === "UND_ERR_CONNECT_TIMEOUT" || code === "ETIMEDOUT") {
    return `Timed out connecting to ${url}. Check the IP address and port, and that nothing (like a firewall) is blocking it.`;
  }
  switch (code) {
    case "ECONNREFUSED":
      return `Nothing is answering at ${url}. Check the port (Sonarr's default is 8989) and that Sonarr is running.`;
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return `Couldn't find the host in ${url}. Check the spelling, or use an IP address instead.`;
    case "EHOSTUNREACH":
    case "ENETUNREACH":
      return `Can't reach ${url} from this server. Check the IP address and that both machines are on the same network.`;
    case "ECONNRESET":
      return `${url} closed the connection. If Sonarr uses plain http, make sure the address doesn't start with https.`;
    default:
      if (code?.startsWith("ERR_TLS") || code?.includes("CERT")) {
        return `Couldn't make a secure connection to ${url} (${code}). Try http:// instead of https://.`;
      }
      return `Couldn't reach Sonarr at ${url}${code ? ` (${code})` : ""}. Check the address and that Sonarr is running.`;
  }
}

export async function sonarrFetch(
  conn: Pick<Connection, "url" | "apiKey">,
  path: string,
  init?: RequestInit & { timeoutMs?: number; quiet?: boolean },
): Promise<Response> {
  const { timeoutMs = 15000, quiet = false, signal, ...rest } = init ?? {};
  const target = `${conn.url}${path}`;
  const method = rest.method ?? "GET";
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const res = await fetch(target, {
      ...rest,
      cache: "no-store",
      headers: { "X-Api-Key": conn.apiKey, Accept: "application/json", ...rest.headers },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!res.ok && !quiet) console.error(`[sonarr] ${method} ${target} -> ${res.status} ${res.statusText}`);
    return res;
  } catch (err) {
    // Next.js aborts fetches when a prerender finishes; let it handle its own errors.
    if (typeof err === "object" && err !== null && "digest" in err) throw err;
    // The caller gave up (the browser closed the search); nothing to report.
    if (signal?.aborted) throw new SonarrError("Cancelled.", 499);
    if (timeout.aborted) {
      console.error(`[sonarr] ${method} ${target} timed out after ${Math.round(timeoutMs / 1000)}s`);
      throw new SonarrError(describeConnectError(conn.url, err), 504);
    }
    const cause = (err as { cause?: { code?: string; message?: string } })?.cause;
    console.error(
      `[sonarr] ${method} ${target} failed: ${cause?.code ?? (err instanceof Error ? err.name : "error")} ${cause?.message ?? (err instanceof Error ? err.message : String(err))}`,
    );
    throw new SonarrError(describeConnectError(conn.url, err));
  }
}

async function getJson<T>(conn: Connection, path: string): Promise<T> {
  const res = await sonarrFetch(conn, path);
  if (res.status === 401) {
    // Stored key no longer works. Env-configured keys can't be fixed by signing in again.
    if (conn.source === "session") redirect("/login?expired=1");
    throw new SonarrError("Sonarr rejected the API key set in SONARR_API_KEY.", 401);
  }
  if (!res.ok) throw new SonarrError(`Sonarr returned ${res.status} for ${path}.`, res.status);
  return (await res.json()) as T;
}

export async function checkConnection(
  conn: Pick<Connection, "url" | "apiKey">,
): Promise<{ ok: true; status: SonarrSystemStatus } | { ok: false; error: string }> {
  let res: Response;
  try {
    res = await sonarrFetch(conn, "/api/v3/system/status", { timeoutMs: 8000 });
  } catch (err) {
    return { ok: false, error: err instanceof SonarrError ? err.message : describeConnectError(conn.url, err) };
  }
  if (res.status === 401) return { ok: false, error: "Sonarr rejected that API key. Copy it again from Sonarr, under Settings, then General." };
  if (res.status === 404) {
    return { ok: false, error: `${conn.url} answered, but has no Sonarr API there. If you set a URL base in Sonarr (like /sonarr), add it to the end of the address.` };
  }
  if (!res.ok) return { ok: false, error: `Sonarr responded with an error (${res.status}). Check the address.` };
  try {
    const status = (await res.json()) as SonarrSystemStatus;
    if (!status?.version) throw new Error();
    return { ok: true, status };
  } catch {
    console.error(`[sonarr] ${conn.url}/api/v3/system/status did not return Sonarr status JSON`);
    return { ok: false, error: "That address answered, but it doesn't look like Sonarr. Check the port and URL base." };
  }
}

export function getAllSeries(conn: Connection) {
  return getJson<SonarrSeries[]>(conn, "/api/v3/series");
}

export async function getSeries(conn: Connection, id: number): Promise<SonarrSeries | null> {
  try {
    return await getJson<SonarrSeries>(conn, `/api/v3/series/${id}`);
  } catch (err) {
    if (err instanceof SonarrError && err.status === 404) return null;
    throw err;
  }
}

export function getEpisodes(conn: Connection, seriesId: number) {
  return getJson<SonarrEpisode[]>(conn, `/api/v3/episode?seriesId=${seriesId}&includeEpisodeFile=true`);
}

/** Episodes airing between start and end (inclusive), with their show attached. */
export function getCalendar(conn: Connection, start: Date, end: Date) {
  const params = new URLSearchParams({
    start: start.toISOString(),
    end: end.toISOString(),
    unmonitored: "true",
    includeSeries: "true",
  });
  return getJson<SonarrCalendarEpisode[]>(conn, `/api/v3/calendar?${params}`);
}

/** Everything in Sonarr's download queue, one entry per episode. */
export function getQueueDetails(conn: Connection) {
  return getJson<SonarrQueueItem[]>(conn, "/api/v3/queue/details");
}

/** Sets the series-level monitored flag on many shows at once (Sonarr's mass editor). */
export async function setSeriesMonitored(conn: Connection, seriesIds: number[], monitored: boolean): Promise<void> {
  const res = await sonarrFetch(conn, "/api/v3/series/editor", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seriesIds, monitored }),
    timeoutMs: 30000,
  });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError(`Sonarr couldn't update the shows (${res.status}).`, res.status);
}

/**
 * Changes one show's quality profile through Sonarr's series editor. Only the profile is sent, so nothing
 * else about the show changes, files are never moved, and Sonarr starts no search.
 */
export async function setSeriesQualityProfile(conn: Connection, seriesId: number, qualityProfileId: number): Promise<void> {
  const res = await sonarrFetch(conn, "/api/v3/series/editor", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seriesIds: [seriesId], qualityProfileId, moveFiles: false }),
    timeoutMs: 30000,
  });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't change the quality profile (${res.status}).`, res.status);
}

/**
 * Removes a show from Sonarr. Its files on disk stay unless deleteFiles is set; addImportListExclusion
 * stops import lists from adding the show back.
 */
export async function deleteSeries(
  conn: Connection,
  seriesId: number,
  options: { deleteFiles: boolean; addImportListExclusion: boolean },
): Promise<void> {
  const qs = new URLSearchParams({
    deleteFiles: String(options.deleteFiles),
    addImportListExclusion: String(options.addImportListExclusion),
  });
  const res = await sonarrFetch(conn, `/api/v3/series/${seriesId}?${qs}`, { method: "DELETE", timeoutMs: 60000 });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (res.status === 404) return; // Already gone.
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't delete the show (${res.status}).`, res.status);
}

/** Sonarr's error message from a failed response body, if it sent one. */
async function errorMessage(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as unknown;
    if (body && typeof body === "object" && "message" in body && typeof body.message === "string") return body.message;
    if (Array.isArray(body)) {
      const first = body[0] as { errorMessage?: string } | undefined;
      if (first?.errorMessage) return first.errorMessage;
    }
  } catch {
    // Not JSON.
  }
  return null;
}

/** Interactive searches wait for every indexer to answer, which can take minutes. */
export const RELEASE_SEARCH_TIMEOUT_MS = 180_000;

export type ReleaseQuery = { episodeId: number } | { seriesId: number; seasonNumber: number };

/**
 * Interactive search: asks Sonarr to query its indexers for one episode or one season and
 * return what they have. Read-only; it never changes indexers and never grabs anything.
 */
export async function searchReleases(conn: Connection, query: ReleaseQuery, signal?: AbortSignal): Promise<SonarrRelease[]> {
  const params =
    "episodeId" in query
      ? new URLSearchParams({ episodeId: String(query.episodeId) })
      : new URLSearchParams({ seriesId: String(query.seriesId), seasonNumber: String(query.seasonNumber) });
  const tooSlow = () => new SonarrError("The indexers took more than 3 minutes to answer. Try again in a moment.", 504);
  let res: Response;
  try {
    res = await sonarrFetch(conn, `/api/v3/release?${params}`, { timeoutMs: RELEASE_SEARCH_TIMEOUT_MS, signal });
  } catch (err) {
    if (err instanceof SonarrError && err.status === 504) throw tooSlow();
    throw err;
  }
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't search (${res.status}).`, res.status);
  let body: unknown;
  try {
    body = await res.json();
  } catch (err) {
    if (signal?.aborted) throw new SonarrError("Cancelled.", 499);
    if (err instanceof Error && err.name === "TimeoutError") throw tooSlow();
    throw new SonarrError("Sonarr sent search results this app couldn't read.", 502);
  }
  return Array.isArray(body) ? (body as SonarrRelease[]) : [];
}

export class ReleaseExpiredError extends SonarrError {
  constructor() {
    super("These results expired. Search again to grab a release.", 404);
    this.name = "ReleaseExpiredError";
  }
}

/** What was searched, so Sonarr can place a release it couldn't match to the show by name. */
export type GrabContext = { episodeId: number } | { seriesId: number; seasonNumber: number };

/**
 * Sends one release from an interactive search to the download client. Sonarr only knows
 * releases from a search in the last 30 minutes; older ones come back as 404 "…in cache…".
 * Sonarr also answers 404 when it can't tell which episodes a release is for, so only the
 * cache message means the results expired. Like Sonarr's own UI, the grab carries the searched
 * episode (or series and season) so those releases can still be grabbed.
 */
export async function grabRelease(conn: Connection, guid: string, indexerId: number, context?: GrabContext): Promise<void> {
  const res = await sonarrFetch(conn, "/api/v3/release", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ guid, indexerId, ...context }),
    timeoutMs: 60_000,
  });
  if (res.ok) return;
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  const message = await errorMessage(res);
  if (isExpiredGrab(res.status, message)) throw new ReleaseExpiredError();
  if (res.status === 404 && message && /manually provided|matching series|parse episodes/i.test(message)) {
    throw new SonarrError("Sonarr couldn't tell which episodes this release is for, so it can't grab it from here.", 404);
  }
  throw new SonarrError(message ?? `Sonarr couldn't grab that release (${res.status}).`, res.status);
}

/** Only Sonarr's "not in cache" answer means the 30-minute results window passed. */
export function isExpiredGrab(status: number, message: string | null): boolean {
  if (status !== 404) return false;
  return message === null || /cache/i.test(message);
}

/** Finds shows on Sonarr's metadata source (the same lookup Sonarr's Add New page uses). */
export async function lookupSeries(conn: Connection, term: string, signal?: AbortSignal): Promise<SonarrLookupSeries[]> {
  const res = await sonarrFetch(conn, `/api/v3/series/lookup?${new URLSearchParams({ term })}`, { timeoutMs: 30_000, signal });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't search for shows (${res.status}).`, res.status);
  const body = (await res.json().catch(() => null)) as unknown;
  return Array.isArray(body) ? (body as SonarrLookupSeries[]) : [];
}

export function getRootFolders(conn: Connection) {
  return getJson<SonarrRootFolder[]>(conn, "/api/v3/rootfolder");
}

export function getQualityProfiles(conn: Connection) {
  return getJson<SonarrQualityProfile[]>(conn, "/api/v3/qualityprofile");
}

export function getTags(conn: Connection) {
  return getJson<SonarrTag[]>(conn, "/api/v3/tag");
}

export async function createTag(conn: Connection, label: string): Promise<SonarrTag> {
  const res = await sonarrFetch(conn, "/api/v3/tag", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label }),
  });
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't create the tag "${label}" (${res.status}).`, res.status);
  return (await res.json()) as SonarrTag;
}

export type NewSeriesOptions = {
  rootFolderPath: string;
  qualityProfileId: number;
  monitor: string;
  monitorNewItems: "all" | "none";
  seriesType: SeriesType;
  seasonFolder: boolean;
  tags: number[];
};

/**
 * Adds a show from a lookup result. Never starts a search: both search flags are always false,
 * whatever the caller asks for. Episodes are found with interactive search only.
 */
export async function addSeries(conn: Connection, show: SonarrLookupSeries, options: NewSeriesOptions): Promise<SonarrSeries> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- a lookup id would make Sonarr treat this as an update
  const { id, path, ...rest } = show;
  const body = {
    ...rest,
    qualityProfileId: options.qualityProfileId,
    rootFolderPath: options.rootFolderPath,
    seasonFolder: options.seasonFolder,
    seriesType: options.seriesType,
    monitored: options.monitor !== "none",
    monitorNewItems: options.monitorNewItems,
    tags: options.tags,
    addOptions: {
      monitor: options.monitor,
      searchForMissingEpisodes: false,
      searchForCutoffUnmetEpisodes: false,
      ignoreEpisodesWithFiles: false,
      ignoreEpisodesWithoutFiles: false,
    },
  };
  const res = await sonarrFetch(conn, "/api/v3/series", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs: 60_000,
  });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't add the show (${res.status}).`, res.status);
  return (await res.json()) as SonarrSeries;
}

/**
 * Lists the folders inside one folder on the Sonarr machine, the same way Sonarr's own folder picker does.
 * An empty path lists the drives (or "/" on Linux and macOS). Read-only.
 */
export async function browseFileSystem(conn: Connection, path: string): Promise<SonarrFileSystemListing> {
  const params = new URLSearchParams({ path, includeFiles: "false", allowFoldersWithoutTrailingSlashes: "true" });
  const res = await sonarrFetch(conn, `/api/v3/filesystem?${params}`, { timeoutMs: 20_000 });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't open that folder (${res.status}).`, res.status);
  const body = (await res.json().catch(() => null)) as SonarrFileSystemListing | null;
  return { parent: body?.parent ?? null, directories: Array.isArray(body?.directories) ? body.directories : [] };
}

/**
 * Points a show at a different folder. Sonarr only stores the new path: moveFiles=false means nothing on
 * disk is moved, copied, renamed or deleted, and editing a show never starts a search.
 */
export async function setSeriesPath(conn: Connection, seriesId: number, path: string): Promise<void> {
  const current = await getSeries(conn, seriesId);
  if (!current) throw new SonarrError("That show is no longer in Sonarr.", 404);
  const res = await sonarrFetch(conn, `/api/v3/series/${seriesId}?moveFiles=false`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...current, path }),
    timeoutMs: 30_000,
  });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't change the folder (${res.status}).`, res.status);
}

/**
 * Every video file in the show's folder: files Sonarr already links to episodes (with episodeFileId) and
 * files it doesn't know yet (without episodes). Read-only.
 */
export async function getSeriesFolderFiles(conn: Connection, seriesId: number): Promise<SonarrManualImportItem[]> {
  const res = await sonarrFetch(conn, `/api/v3/manualimport?seriesId=${seriesId}&filterExistingFiles=false`, { timeoutMs: 120_000 });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't read the show's folder (${res.status}).`, res.status);
  const body = (await res.json().catch(() => null)) as unknown;
  return Array.isArray(body) ? (body as SonarrManualImportItem[]) : [];
}

/** The video files Sonarr sees inside a folder, at any depth. Read-only. Empty when the folder doesn't exist. */
export async function getVideoFiles(conn: Connection, path: string): Promise<{ path: string; relativePath?: string; name?: string }[]> {
  const res = await sonarrFetch(conn, `/api/v3/filesystem/mediafiles?${new URLSearchParams({ path })}`, { timeoutMs: 120_000 });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't read that folder (${res.status}).`, res.status);
  const body = (await res.json().catch(() => null)) as unknown;
  return Array.isArray(body) ? (body as { path: string }[]).filter((f) => typeof f?.path === "string") : [];
}

export type MatchRequest = { path: string; seriesId: number; episodeIds?: number[] };

/**
 * Asks Sonarr which season and episodes each file is (from its name), or checks a file against episodes
 * the user picked. Read-only: Sonarr only answers, nothing is linked or moved.
 */
export async function matchFiles(conn: Connection, files: MatchRequest[]): Promise<SonarrManualImportItem[]> {
  if (files.length === 0) return [];
  const body = files.map((f) => ({
    path: f.path,
    seriesId: f.seriesId,
    episodeIds: f.episodeIds ?? [],
    quality: { quality: { id: 0, name: "Unknown" }, revision: { version: 1, real: 0, isRepack: false } },
    languages: [{ id: 0, name: "Unknown" }],
    releaseGroup: "",
    indexerFlags: 0,
    releaseType: "unknown",
  }));
  const res = await sonarrFetch(conn, "/api/v3/manualimport", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs: 120_000,
  });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't read those files (${res.status}).`, res.status);
  const out = (await res.json().catch(() => null)) as unknown;
  return Array.isArray(out) ? (out as SonarrManualImportItem[]) : [];
}

export type LinkFile = {
  path: string;
  seriesId: number;
  episodeIds: number[];
  quality: unknown;
  languages: unknown;
  releaseGroup: string;
  indexerFlags: number;
  releaseType: string;
};

/**
 * The only Sonarr commands this app starts. Both work on files already on disk; neither searches
 * indexers or downloads anything.
 * - RescanSeries: Sonarr reads the show's folder again.
 * - ManualImport: links files to episodes. Files inside the show's folder stay where they are.
 */
type AllowedCommand = { name: "RescanSeries"; seriesId: number } | { name: "ManualImport"; files: LinkFile[]; importMode: "copy" };
const ALLOWED_COMMANDS = new Set(["RescanSeries", "ManualImport"]);

export async function startCommand(conn: Connection, command: AllowedCommand): Promise<SonarrCommand> {
  if (!ALLOWED_COMMANDS.has(command.name)) throw new SonarrError("That command isn't allowed.", 400);
  const res = await sonarrFetch(conn, "/api/v3/command", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
    timeoutMs: 30_000,
  });
  if (res.status === 401) throw new SonarrError("Sonarr rejected the API key.", 401);
  if (!res.ok) throw new SonarrError((await errorMessage(res)) ?? `Sonarr couldn't start that (${res.status}).`, res.status);
  return (await res.json()) as SonarrCommand;
}

export function getCommand(conn: Connection, id: number) {
  return getJson<SonarrCommand>(conn, `/api/v3/command/${id}`);
}
