const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });
const fullFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** "Today", "Tomorrow", "Fri, Dec 5" or "Dec 5, 2024" relative to now. */
export function formatAirDate(iso: string | undefined, now: Date, withTime = false): string {
  if (!iso) return "TBA";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "TBA";
  const days = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000);
  let label: string;
  if (days === 0) label = "Today";
  else if (days === 1) label = "Tomorrow";
  else if (days === -1) label = "Yesterday";
  else if (days > 1 && days < 7) label = dayFmt.format(d);
  else if (d.getFullYear() === now.getFullYear()) label = dayFmt.format(d);
  else label = fullFmt.format(d);
  return withTime && days >= -1 && days < 7 ? `${label}, ${timeFmt.format(d)}` : label;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i >= 3 ? 1 : 0)} ${units[i]}`;
}

export function pad(n: number) {
  return String(n).padStart(2, "0");
}
