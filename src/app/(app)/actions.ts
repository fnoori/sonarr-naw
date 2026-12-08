"use server";

import { findConnection, setSeriesMonitored, SonarrError } from "@/lib/sonarr/client";

export type BatchResult = { ok: true } | { ok: false; error: string };

/** Marks the given shows monitored or unmonitored. The only batch edit allowed for now. */
export async function setMonitored(seriesIds: number[], monitored: boolean): Promise<BatchResult> {
  if (typeof monitored !== "boolean") return { ok: false, error: "Invalid request." };
  if (!Array.isArray(seriesIds) || seriesIds.length === 0 || seriesIds.length > 10000) {
    return { ok: false, error: "Select at least one show." };
  }
  const ids = [...new Set(seriesIds)];
  if (!ids.every((id) => Number.isInteger(id) && id > 0)) return { ok: false, error: "Invalid show selection." };

  const conn = await findConnection();
  if (!conn) return { ok: false, error: "You're signed out. Sign in again and retry." };

  try {
    await setSeriesMonitored(conn, ids, monitored);
    return { ok: true };
  } catch (err) {
    if (err instanceof SonarrError) return { ok: false, error: err.message };
    throw err;
  }
}
