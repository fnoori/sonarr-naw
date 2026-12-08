/**
 * The monogram logo mark: a rounded gradient S with a signal dot, drawn on a 64×64 grid.
 * Shared by the in-app <Logo>, the favicon (src/app/icon.svg) and the PNG home screen icons,
 * so keep icon.svg in sync when changing anything here.
 */

/** Dark tile behind the mark, top to bottom. */
export const LOGO_TILE = { from: "#1d1d27", to: "#0b0b10" } as const;

/** Glyph gradient stops: sky to indigo to violet. */
const GLYPH_STOPS = [
  { offset: 0, color: "#7dd3fc" },
  { offset: 0.55, color: "#8b93ff" },
  { offset: 1, color: "#c084fc" },
] as const;

/**
 * The glyph's SVG children. `gradientId` must be unique on the page: duplicate ids break the
 * gradient when the first copy sits in a hidden element.
 */
export function LogoGlyph({ gradientId }: { gradientId: string }) {
  const fill = `url(#${gradientId})`;
  return (
    <>
      <defs>
        <linearGradient id={gradientId} x1="20" y1="14" x2="44" y2="50" gradientUnits="userSpaceOnUse">
          {GLYPH_STOPS.map((s) => (
            <stop key={s.offset} offset={s.offset} stopColor={s.color} />
          ))}
        </linearGradient>
      </defs>
      <path
        d="M38.5 16H28.5a8 8 0 0 0 0 16h7a8 8 0 0 1 0 16H21"
        fill="none"
        stroke={fill}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="16" r="3.4" fill={GLYPH_STOPS[0].color} />
    </>
  );
}
