"use server";

import { MONITOR_OPTIONS, SERIES_TYPES, type AddSeriesInput } from "@/lib/add-series";
import { addSeries as addToSonarr, createTag, findConnection, getTags, lookupSeries, SonarrError } from "@/lib/sonarr/client";

export type AddResult = { ok: true; id: number } | { ok: false; error: string };

const posInt = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n > 0;

/**
 * Adds a show to Sonarr. The show's details are looked up again here by TVDB id rather than
 * trusted from the browser. Never searches for episodes (see addSeries in the client).
 */
export async function addSeries(input: AddSeriesInput): Promise<AddResult> {
  if (!input || !posInt(input.tvdbId) || !posInt(input.qualityProfileId)) return { ok: false, error: "Invalid request." };
  if (typeof input.rootFolderPath !== "string" || !input.rootFolderPath.trim()) return { ok: false, error: "Pick a root folder." };
  if (!MONITOR_OPTIONS.some((o) => o.id === input.monitor)) return { ok: false, error: "Pick what to monitor." };
  if (!SERIES_TYPES.some((t) => t.id === input.seriesType)) return { ok: false, error: "Pick a series type." };
  if (input.monitorNewItems !== "all" && input.monitorNewItems !== "none") return { ok: false, error: "Invalid request." };
  if (typeof input.seasonFolder !== "boolean") return { ok: false, error: "Invalid request." };
  if (!Array.isArray(input.tagIds) || !input.tagIds.every(posInt) || !Array.isArray(input.newTags)) return { ok: false, error: "Invalid tags." };
  const newTags = [...new Set(input.newTags.map((t) => (typeof t === "string" ? t.trim().toLowerCase() : "")).filter(Boolean))];
  if (newTags.some((t) => t.length > 64 || !/^[a-z0-9-]+$/.test(t))) {
    return { ok: false, error: "Tags can only use lowercase letters, numbers and dashes." };
  }

  const conn = await findConnection();
  if (!conn) return { ok: false, error: "You're signed out. Sign in again and retry." };

  try {
    const matches = await lookupSeries(conn, `tvdb:${input.tvdbId}`);
    const show = matches.find((s) => s.tvdbId === input.tvdbId);
    if (!show) return { ok: false, error: "Sonarr couldn't find this show any more. Search again." };
    if (show.id && show.id > 0) return { ok: true, id: show.id };

    const tagIds = new Set(input.tagIds);
    if (newTags.length) {
      const existing = await getTags(conn);
      for (const label of newTags) {
        const found = existing.find((t) => t.label.toLowerCase() === label);
        tagIds.add(found ? found.id : (await createTag(conn, label)).id);
      }
    }

    const added = await addToSonarr(conn, show, {
      rootFolderPath: input.rootFolderPath,
      qualityProfileId: input.qualityProfileId,
      monitor: input.monitor,
      monitorNewItems: input.monitorNewItems,
      seriesType: input.seriesType,
      seasonFolder: input.seasonFolder,
      tags: [...tagIds],
    });
    return { ok: true, id: added.id };
  } catch (err) {
    if (err instanceof SonarrError) return { ok: false, error: err.message };
    throw err;
  }
}
