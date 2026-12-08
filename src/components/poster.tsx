"use client";
/* eslint-disable @next/next/no-img-element -- images stream from our own Sonarr proxy route */

import { useState, type ReactNode } from "react";

type Props = {
  src: string | null;
  fallback?: string | null;
  title: string;
  className?: string;
  eager?: boolean;
  children?: ReactNode;
};

export function Poster({ src, fallback = null, title, className = "", eager = false, children }: Props) {
  // 0: Sonarr's copy, 1: original artwork URL, 2: give up and show the title.
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const current = attempt === 0 ? (src ?? fallback) : attempt === 1 && src ? fallback : null;

  return (
    <div className={`relative isolate aspect-[2/3] overflow-hidden rounded-xl bg-surface-2 ${className}`}>
      {current ? (
        <img
          key={current}
          // Images that finish before hydration never fire onLoad, so check on mount too.
          ref={(el) => {
            if (el?.complete && el.naturalWidth > 0) setLoaded(true);
          }}
          src={current}
          alt=""
          referrerPolicy="no-referrer"
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(false);
            setAttempt((a) => a + 1);
          }}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      ) : (
        <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-br from-surface-2 via-surface-2 to-line p-3">
          <span className="line-clamp-3 text-[13px] font-semibold leading-tight text-foreground/80">{title}</span>
        </div>
      )}
      {children}
      <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-black/5 dark:ring-white/[0.07]" />
    </div>
  );
}
