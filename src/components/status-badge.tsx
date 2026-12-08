import type { SeriesStatus } from "@/lib/sonarr/types";

const STYLES: Record<SeriesStatus, { label: string; dot: string }> = {
  continuing: { label: "Continuing", dot: "bg-emerald-500" },
  upcoming: { label: "Upcoming", dot: "bg-sky-500" },
  ended: { label: "Ended", dot: "bg-zinc-400" },
  deleted: { label: "Removed", dot: "bg-red-500" },
};

export function StatusBadge({ status, className = "" }: { status: SeriesStatus; className?: string }) {
  const s = STYLES[status] ?? STYLES.ended;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${className}`}>
      <span className={`size-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}

export function ProgressBar({ value, total, className = "" }: { value: number; total: number; className?: string }) {
  const pct = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  const color = total === 0 ? "bg-zinc-400" : pct >= 100 ? "bg-emerald-500" : "bg-accent";
  return (
    <div
      className={`h-1.5 overflow-hidden rounded-full bg-surface-2 ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
      aria-label={`${value} of ${total} episodes downloaded`}
    >
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
