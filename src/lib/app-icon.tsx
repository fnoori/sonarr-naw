import { ImageResponse } from "next/og";
import { LogoGlyph, LOGO_TILE } from "@/lib/logo-mark";

/**
 * The app logo as a square PNG for home screens. The dark tile fills the whole square
 * because phones cut their own rounded shape. `inset` shrinks the glyph for
 * maskable icons, whose outer edge the launcher may crop.
 */
export function appIconResponse(size: number, { inset = 1 }: { inset?: number } = {}) {
  const glyph = Math.round(size * inset);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: `linear-gradient(180deg, ${LOGO_TILE.from}, ${LOGO_TILE.to})`,
        }}
      >
        <svg width={glyph} height={glyph} viewBox="0 0 64 64">
          <LogoGlyph gradientId="glyph" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
