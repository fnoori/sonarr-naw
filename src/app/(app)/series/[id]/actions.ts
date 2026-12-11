"use server";

import { revalidatePath } from "next/cache";
import { findConnection, getQualityProfiles, setSeriesQualityProfile, SonarrError } from "@/lib/sonarr/client";

export type ProfileResult = { ok: true } | { ok: false; error: string };

const posInt = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;

/** Changes a show's quality profile. Never starts a search or moves files. */
export async function changeQualityProfile(seriesId: number, qualityProfileId: number): Promise<ProfileResult> {
  if (!posInt(seriesId) || !posInt(qualityProfileId)) return { ok: false, error: "Invalid request." };

  const conn = await findConnection();
  if (!conn) return { ok: false, error: "You're signed out. Sign in again and retry." };

  try {
    const profiles = await getQualityProfiles(conn);
    if (!profiles.some((p) => p.id === qualityProfileId)) return { ok: false, error: "That quality profile no longer exists in Sonarr." };
    await setSeriesQualityProfile(conn, seriesId, qualityProfileId);
  } catch (err) {
    if (err instanceof SonarrError) return { ok: false, error: err.message };
    throw err;
  }
  revalidatePath(`/series/${seriesId}`);
  return { ok: true };
}
