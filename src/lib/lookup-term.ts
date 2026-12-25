/**
 * Lets people search by id without typing the "imdb:" style prefixes Sonarr needs:
 * a bare IMDb id (tt0133093), or an IMDb or TMDB link, becomes the prefixed form.
 * Everything else is returned as typed.
 */
export function toLookupTerm(input: string): string {
  const term = input.trim();
  const imdb = term.match(/^(?:imdb(?:id)?:\s*)?(tt\d{7,})$/i) ?? term.match(/\bimdb\.com\/\S*?title\/(tt\d{7,})/i);
  if (imdb) return `imdb:${imdb[1].toLowerCase()}`;
  const tmdb = term.match(/\bthemoviedb\.org\/tv\/(\d+)/i);
  if (tmdb) return `tmdb:${tmdb[1]}`;
  return term;
}

/** A plain number could be a TVDB id or a title (1883, 24), so it's looked up as both. */
export function numericId(term: string): number | null {
  return /^\d{1,9}$/.test(term) && Number(term) > 0 ? Number(term) : null;
}

/** Titles that are exactly the number come first, then the id's match, then the other title matches. */
export function mergeNumericResults<T extends { title: string; tvdbId?: number }>(id: number, term: string, byTitle: T[], byId: T[]): T[] {
  const idMatch = byId.filter((r) => r.tvdbId === id);
  const others = byTitle.filter((r) => r.tvdbId !== id);
  return [...others.filter((r) => r.title.trim() === term), ...idMatch, ...others.filter((r) => r.title.trim() !== term)];
}
