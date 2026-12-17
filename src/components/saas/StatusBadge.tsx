import { cn } from "@/lib/utils";

const POSITIVE = new Set([
  "PAID", "COMPLETED", "APPROVED", "DELIVERED", "AVAILABLE", "ACTIVE", "SENT", "RESOLVED", "RECEIVED", "RECONCILED", "CONFIRMED", "IN_STOCK", "VERIFIED",
]);

const WARNING = new Set([
  "DRAFT", "PENDING", "PARTIAL", "OUT_FOR_DELIVERY", "IN_TRANSIT", "PICKED_UP", "ON_TRIP", "RESCHEDULED", "LOW_STOCK", "DISPATCHED_3PL", "PAUSED", "PARTIALLY_RECEIVED",
]);

const DANGER = new Set([
  "OVERDUE", "FAILED", "CANCELLED", "REJECTED", "OPEN", "OUT_OF_STOCK", "OFF_DUTY", "EXPIRED", "RTO_INITIATED", "RTO_DELIVERED", "REFUNDED",
]);

export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  const raw = String(status || "UNKNOWN").toUpperCase();
  const label = raw.replace(/_/g, " ");

  let tone = "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700";
  let dot = "bg-slate-400";

  if (POSITIVE.has(raw)) {
    tone = "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60";
    dot = "bg-emerald-500";
  } else if (WARNING.has(raw)) {
    tone = "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60";
    dot = "bg-amber-500";
  } else if (DANGER.has(raw)) {
    tone = "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60";
    dot = "bg-rose-500";
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap capitalize",
        tone,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dot)} />
      {label.toLowerCase()}
    </span>
  );
}
