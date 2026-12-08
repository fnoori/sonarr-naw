import { useId } from "react";
import { LogoGlyph, LOGO_TILE } from "@/lib/logo-mark";

export function Logo({ className = "" }: { className?: string }) {
  // useId keeps each copy's gradient id unique, since several logos (some hidden) can share a page.
  const gradientId = `logo-${useId().replace(/:/g, "")}`;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-[25%] ring-1 ring-inset ring-white/10 ${className}`}
      style={{ background: `linear-gradient(180deg, ${LOGO_TILE.from}, ${LOGO_TILE.to})` }}
    >
      <svg viewBox="0 0 64 64" className="size-full">
        <LogoGlyph gradientId={gradientId} />
      </svg>
    </span>
  );
}
