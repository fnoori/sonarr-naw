import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "./icons";
import { Logo } from "./logo";

/**
 * Top bar inside the content column. On desktop the sidebar carries the logo, so a
 * header without a back link only shows on phones. On phones it scrolls away with the
 * page to leave more room for content; on desktop it stays pinned.
 */
export function AppHeader({ children, back }: { children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header
      className={`relative z-30 border-b border-line bg-background/75 pt-safe backdrop-blur-xl backdrop-saturate-150 md:sticky md:top-0 ${back ? "" : "md:hidden"}`}
    >
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-safe sm:px-6">
        {back ? (
          <Link href={back.href} className="tap -ml-2 flex min-h-11 items-center gap-0.5 rounded-full pl-1 pr-3 text-[15px] font-medium text-accent">
            <ChevronLeft className="size-5" />
            {back.label}
          </Link>
        ) : (
          <Link href="/" className="flex items-center gap-2.5">
            <Logo className="size-7" />
            <span className="text-[17px] font-semibold tracking-tight">Sonarr</span>
          </Link>
        )}
        <div className="ml-auto flex items-center gap-1 md:hidden">{children}</div>
      </div>
    </header>
  );
}
