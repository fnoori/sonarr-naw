import type { SonarrImage } from "./types";

type CoverType = SonarrImage["coverType"];

/** Sonarr pre-generates these smaller sizes next to each original image. */
const SIZES: Partial<Record<CoverType, number[]>> = {
  poster: [250, 500],
  fanart: [360, 180],
  banner: [70, 35],
};

export type Cover = {
  /** Sonarr's cached copy, proxied through this app so the API key stays on the server. */
  src: string | null;
  /** The original artwork on TVDB/TMDB, used if the cached copy can't be loaded. */
  fallback: string | null;
};

export function cover(images: SonarrImage[] | undefined, type: CoverType, size?: number): Cover {
  const image = images?.find((i) => i.coverType === type);
  if (!image) return { src: null, fallback: null };

  let src: string | null = null;
  const at = image.url?.indexOf("/MediaCover/") ?? -1;
  if (image.url && at !== -1) {
    const [path, query] = image.url.slice(at).split("?");
    let finalPath = path;
    if (size && SIZES[type]?.includes(size)) {
      finalPath = path.replace(/(\.[a-z]+)$/i, `-${size}$1`);
    }
    const version = new URLSearchParams(query ?? "").get("lastWrite");
    const params = new URLSearchParams({ path: finalPath });
    if (version) params.set("v", version);
    src = `/api/image?${params}`;
  }

  const fallback = image.remoteUrl && /^https:\/\//i.test(image.remoteUrl) ? image.remoteUrl : null;
  return src ? { src, fallback } : { src: fallback, fallback: null };
}
