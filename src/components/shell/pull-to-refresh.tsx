"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/*
 * Pull down at the top of a page to refresh it, for the installed (Home Screen) app, where
 * iOS has no pull-to-refresh of its own. In a browser tab the browser's own gesture stays.
 *
 * A refresh re-renders the page's server components (router.refresh) and runs any handlers
 * that client components registered with useRefreshHandler, for data they hold themselves.
 *
 * The page content moves down with the finger through `top` (set on <html> as --ptr), not a
 * transform, so fixed bars inside the page stay pinned to the screen.
 */

type Handler = () => Promise<unknown> | void;
const handlers = new Set<Handler>();

/** Run `fn` on pull-to-refresh. The spinner stays up until its promise settles. */
export function useRefreshHandler(fn: Handler) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    const run: Handler = () => ref.current();
    handlers.add(run);
    return () => {
      handlers.delete(run);
    };
  }, []);
}

/** Pull distance (after resistance) that triggers a refresh, and where the content rests meanwhile. */
const TRIGGER = 72;
const HOLD = 60;
const MAX = 160;
/** Keep the spinner up at least this long, so a fast refresh doesn't flash. */
const MIN_SPIN = 600;
const GIVE_UP = 20_000;

type Phase = "idle" | "pulling" | "refreshing";

/** Rubber-band resistance: follows the finger at first, then stiffens toward MAX. */
function resist(dy: number) {
  return MAX * (1 - 1 / (dy / MAX + 1));
}

/** True when the touch started inside something that is itself scrolled down. */
function inScrolledArea(target: EventTarget | null) {
  let el = target instanceof Element ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollTop > 0) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === "auto" || oy === "scroll") return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function PullToRefresh() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [pull, setPull] = useState(0);
  const [isPending, startTransition] = useTransition();
  const phaseRef = useRef<Phase>("idle");
  const work = useRef<{ started: number; done: boolean } | null>(null);

  // Drive the content offset and its animation from one place.
  const setOffset = (px: number, animate: boolean) => {
    const root = document.documentElement;
    root.style.setProperty("--ptr", `${px}px`);
    if (animate) root.dataset.ptrSettle = "";
    else delete root.dataset.ptrSettle;
    setPull(px);
  };

  const refresh = () => {
    phaseRef.current = "refreshing";
    setPhase("refreshing");
    setOffset(HOLD, true);
    const job = { started: Date.now(), done: false };
    work.current = job;
    startTransition(async () => {
      router.refresh();
      await Promise.allSettled([...handlers].map((fn) => Promise.resolve().then(fn)));
      job.done = true;
    });
  };
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });

  // Finish once the server render and every handler are done, after the minimum spin.
  useEffect(() => {
    if (phase !== "refreshing" || isPending) return;
    const job = work.current;
    if (!job) return;
    const finish = () => {
      if (work.current !== job) return;
      work.current = null;
      phaseRef.current = "idle";
      setPhase("idle");
      setOffset(0, true);
    };
    const wait = Math.max(0, job.started + MIN_SPIN - Date.now());
    const id = window.setTimeout(finish, wait);
    return () => window.clearTimeout(id);
  }, [phase, isPending]);

  // Never leave the spinner up if something hangs.
  useEffect(() => {
    if (phase !== "refreshing") return;
    const id = window.setTimeout(() => {
      work.current = null;
      phaseRef.current = "idle";
      setPhase("idle");
      setOffset(0, true);
    }, GIVE_UP);
    return () => window.clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!standalone) return;

    let start: { x: number; y: number } | null = null;
    let engaged = false;
    let offset = 0;

    const reset = () => {
      start = null;
      engaged = false;
    };

    const onStart = (e: TouchEvent) => {
      reset();
      if (e.touches.length !== 1 || phaseRef.current === "refreshing") return;
      if (window.scrollY > 0 || document.querySelector("dialog[open]")) return;
      if (inScrolledArea(e.target)) return;
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY };
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) {
        if (engaged) release(false);
        reset();
        return;
      }
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (!engaged) {
        // Decide on the first move: only a downward, mostly vertical drag at the very top.
        if (dy <= 0 || Math.abs(dx) > dy || window.scrollY > 0 || !e.cancelable) {
          reset();
          return;
        }
        engaged = true;
        phaseRef.current = "pulling";
        setPhase("pulling");
      }
      e.preventDefault();
      offset = resist(Math.max(0, dy));
      setOffset(offset, false);
    };

    const release = (allowRefresh: boolean) => {
      const armed = allowRefresh && offset >= TRIGGER;
      offset = 0;
      if (armed) {
        refreshRef.current();
      } else {
        phaseRef.current = "idle";
        setPhase("idle");
        setOffset(0, true);
      }
    };

    const onEnd = (e: TouchEvent) => {
      if (engaged) release(e.type === "touchend");
      reset();
    };

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onEnd);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
      document.documentElement.style.removeProperty("--ptr");
    };
  }, []);

  const refreshing = phase === "refreshing";
  const progress = refreshing ? 1 : Math.min(1, pull / TRIGGER);
  const armed = phase === "pulling" && pull >= TRIGGER;
  const visible = phase !== "idle" || pull > 0;
  // The ring: 0 to 85% of a circle as the finger pulls, a spinning arc while refreshing.
  const R = 9;
  const C = 2 * Math.PI * R;

  return (
    <div
      aria-hidden={!refreshing}
      role={refreshing ? "status" : undefined}
      className="ptr-indicator pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-30 flex justify-center"
      style={{ opacity: visible ? Math.min(1, pull / 24) : 0 }}
    >
      <span className="sr-only">{refreshing ? "Refreshing" : ""}</span>
      <div
        className="flex size-9 items-center justify-center rounded-full border border-line bg-surface text-accent shadow-lg shadow-shadow"
        style={{ transform: `translateY(${Math.max(-36, pull / 2 - 18)}px) scale(${0.6 + 0.4 * progress})` }}
      >
        <svg viewBox="0 0 24 24" className={`size-6 ${refreshing ? "animate-spin" : ""}`} fill="none">
          {!refreshing && <circle cx="12" cy="12" r={R} stroke="currentColor" strokeOpacity="0.15" strokeWidth="2.25" />}
          <circle
            cx="12"
            cy="12"
            r={R}
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={refreshing ? C * 0.72 : C * (1 - 0.85 * progress)}
            transform="rotate(-90 12 12)"
          />
          {!refreshing && (
            <path
              d="M12 8.5v7m0 0-3-3m3 3 3-3"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="origin-center transition-transform duration-200"
              style={{ transform: armed ? "rotate(180deg)" : undefined, transformBox: "fill-box" }}
            />
          )}
        </svg>
      </div>
    </div>
  );
}
