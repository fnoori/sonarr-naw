type P = { className?: string };
const base = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const SearchIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
export const ChevronDown = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);
export const ChevronLeft = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);
export const SortIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M3 6h13M3 12h9M3 18h5M17 10v10m0 0-3-3m3 3 3-3" />
  </svg>
);
export const LogOutIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
  </svg>
);
export const CheckIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base} strokeWidth={2.5}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
export const ClockIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
export const AlertIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v4m0 4h.01" />
  </svg>
);
export const MinusIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12h8" />
  </svg>
);
export const XIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
export const ChevronRight = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="m9 18 6-6-6-6" />
  </svg>
);
export const LibraryIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </svg>
);
export const CalendarIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
    <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
  </svg>
);
export const SidebarIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <rect x="3" y="3.5" width="18" height="17" rx="2.5" />
    <path d="M9 3.5v17" />
  </svg>
);
export const BookmarkIcon = ({ className, filled = false }: P & { filled?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base} fill={filled ? "currentColor" : "none"}>
    <path d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1z" />
  </svg>
);
export const BookmarkOffIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M19 15.5V4.5a1 1 0 0 0-1-1H8.5M5 6v15l7-4.5 5 3.2M3 3l18 18" />
  </svg>
);
export const CheckCircleIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12 2.5 2.5 4.5-5" />
  </svg>
);
export const DownloadIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" />
  </svg>
);
export const ArrowUpIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base} strokeWidth={2.5}>
    <path d="M12 19V5m0 0-6 6m6-6 6 6" />
  </svg>
);
export const ExternalIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);
export const RefreshIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
  </svg>
);
export const FilterIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M4 5h16l-6 7.5V19l-4 2v-8.5z" />
  </svg>
);
export const Spinner = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`animate-spin ${className ?? ""}`} fill="none">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
export const PlusIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base} strokeWidth={2.25}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const FolderIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);
export const FileVideoIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m10 9 5 3-5 3z" />
  </svg>
);
export const TrashIcon = ({ className }: P) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...base}>
    <path d="M3 6h18M8 6V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V6m2.5 0-.8 13.1a2 2 0 0 1-2 1.9H8.3a2 2 0 0 1-2-1.9L5.5 6M10 11v6M14 11v6" />
  </svg>
);
