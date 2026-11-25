import type { JourneyStatus } from "@/lib/types";

const STATUS: Record<JourneyStatus, { label: string; className: string }> = {
  WAITING_FOR_TRAVELLER: {
    label: "Waiting for traveller",
    className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  },
  ACTIVE: { label: "Live", className: "bg-brand-teal/15 text-accent" },
  PAUSED: { label: "Paused", className: "bg-surface-muted text-muted" },
  ARRIVED: { label: "Arrived", className: "bg-brand-teal/15 text-accent" },
  ENDED: { label: "Ended", className: "bg-surface-muted text-muted" },
};

export function JourneyStatusBadge({ status }: { status: JourneyStatus }) {
  const { label, className } = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${className}`}>
      {status === "ACTIVE" && <span className="h-1.5 w-1.5 rounded-full bg-brand-teal" aria-hidden />}
      {label}
    </span>
  );
}
