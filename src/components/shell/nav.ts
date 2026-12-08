import { CalendarIcon, LibraryIcon } from "../icons";

export type NavItem = {
  href: string;
  label: string;
  Icon: typeof LibraryIcon;
  /** Paths that also count as this section, such as a show page for Library. */
  match: (pathname: string) => boolean;
  soon?: boolean;
};

export const NAV: NavItem[] = [
  { href: "/", label: "Library", Icon: LibraryIcon, match: (p) => p === "/" || p.startsWith("/series") || p.startsWith("/add") },
  { href: "/calendar", label: "Calendar", Icon: CalendarIcon, match: (p) => p.startsWith("/calendar") },
];
