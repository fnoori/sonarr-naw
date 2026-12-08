"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { SidebarIcon } from "../icons";
import { Logo } from "../logo";
import { NAV } from "./nav";

export const SIDEBAR_KEY = "sonarr-naw:sidebar";

function setCollapsed(collapsed: boolean) {
  document.documentElement.dataset.sidebar = collapsed ? "collapsed" : "expanded";
  try {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "expanded");
  } catch {
    // Private mode or blocked storage: the choice just won't be remembered.
  }
}

function isCollapsed() {
  return document.documentElement.dataset.sidebar === "collapsed";
}

function subscribeToSidebar(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] });
  return () => observer.disconnect();
}

/** Desktop sidebar. Collapses to icons; the choice is remembered in this browser. */
export function Sidebar({ footer }: { footer?: ReactNode }) {
  const collapsed = useSyncExternalStore(subscribeToSidebar, isCollapsed, () => false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setCollapsed(!isCollapsed());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = () => setCollapsed(!collapsed);

  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-surface/60 backdrop-blur-xl transition-[width] duration-200 ease-out md:flex sidebar-collapsed:w-[4.5rem]"
      aria-label="Main"
    >
      <div className="flex h-16 items-center gap-2.5 px-[1.375rem]">
        <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label="Sonarr home">
          <Logo className="size-7 shrink-0" />
          <span className="truncate text-[17px] font-semibold tracking-tight transition-opacity duration-150 sidebar-collapsed:pointer-events-none sidebar-collapsed:opacity-0">
            Sonarr
          </span>
        </Link>
      </div>

      <Suspense fallback={<SidebarNav pathname={null} />}>
        <ActiveSidebarNav />
      </Suspense>

      <div className="space-y-0.5 border-t border-line px-3 py-3">
        {footer}
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={`${collapsed ? "Expand" : "Collapse"} sidebar (⌘B)`}
          className="flex h-10 w-full items-center gap-3 overflow-hidden rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
        >
          <SidebarIcon className="size-5 shrink-0" />
          <span className="flex-1 truncate text-left transition-opacity duration-150 sidebar-collapsed:opacity-0">Collapse</span>
          <kbd className="font-sans text-[11px] text-muted/70 transition-opacity duration-150 sidebar-collapsed:opacity-0">⌘B</kbd>
        </button>
      </div>
    </aside>
  );
}

function ActiveSidebarNav() {
  return <SidebarNav pathname={usePathname()} />;
}

function SidebarNav({ pathname }: { pathname: string | null }) {
  return (
      <nav className="flex-1 space-y-0.5 px-3 pt-2">
        {NAV.map(({ href, label, Icon, match, soon }) => {
          const active = pathname !== null && match(pathname);
          const content = (
            <>
              <Icon className="size-5 shrink-0" />
              <span className="flex-1 truncate transition-opacity duration-150 sidebar-collapsed:opacity-0">{label}</span>
              {soon && (
                <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted transition-opacity duration-150 sidebar-collapsed:opacity-0">
                  Soon
                </span>
              )}
            </>
          );
          const cls = `group relative flex h-10 items-center gap-3 overflow-hidden rounded-xl px-3 text-sm font-medium transition-colors ${
            active ? "bg-accent/12 text-accent" : soon ? "cursor-default text-muted/60" : "text-muted hover:bg-surface-2 hover:text-foreground"
          }`;
          return soon ? (
            <div key={href} className={cls} title={`${label} (coming soon)`} aria-disabled="true">
              {content}
            </div>
          ) : (
            <Link key={href} href={href} className={cls} title={label} aria-current={active ? "page" : undefined}>
              {content}
            </Link>
          );
        })}
      </nav>
  );
}

/** Phone tab bar, pinned to the bottom above the home indicator. */
export function TabBar() {
  return (
    <Suspense fallback={<TabBarView pathname={null} />}>
      <ActiveTabBar />
    </Suspense>
  );
}

function ActiveTabBar() {
  return <TabBarView pathname={usePathname()} />;
}

function TabBarView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background/80 pb-[var(--tab-bar-inset)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
    >
      <ul className="mx-auto flex h-[var(--tab-bar)] max-w-md items-stretch justify-around">
        {NAV.map(({ href, label, Icon, match, soon }) => {
          const active = pathname !== null && match(pathname);
          const inner = (
            <>
              <Icon className="size-6" />
              <span className="text-[10px] leading-3 font-medium">{soon ? `${label} · Soon` : label}</span>
            </>
          );
          return (
            <li key={href} className="flex flex-1">
              {soon ? (
                <span className="flex flex-1 flex-col items-center justify-center gap-0.5 text-muted/50" aria-disabled="true">
                  {inner}
                </span>
              ) : (
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`tap flex flex-1 flex-col items-center justify-center gap-0.5 ${active ? "text-accent" : "text-muted"}`}
                >
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
