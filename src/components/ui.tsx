// Small shared display pieces for the HR pages.
import type { TaskStatus } from "@/generated/prisma/enums";

export function ProgressBar({ percent }: { percent: number }) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className="flex items-center gap-2" aria-label={`${p}% complete`}>
      <div className="h-2 w-24 overflow-hidden rounded-full bg-zinc-200">
        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${p}%` }} />
      </div>
      <span className="text-xs tabular-nums text-zinc-600">{p}%</span>
    </div>
  );
}

const STATUS_STYLE: Record<TaskStatus, string> = {
  TODO: "bg-zinc-100 text-zinc-700",
  IN_PROGRESS: "bg-sky-100 text-sky-800",
  DONE: "bg-emerald-100 text-emerald-800",
  SKIPPED: "bg-zinc-100 text-zinc-500 line-through",
};
const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
  SKIPPED: "Skipped",
};

export function TaskStatusBadge({ status, overdue }: { status: TaskStatus; overdue?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
      {overdue && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Overdue</span>}
    </span>
  );
}

export function TableSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="animate-pulse space-y-2" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-10 rounded bg-zinc-100" />
      ))}
    </div>
  );
}

export const LANGUAGE_LABEL: Record<string, string> = { en: "English", ja: "日本語" };

/** "Ready", or "Check the text" when an uploaded document's text looks garbled. */
export function DocumentStatus({ garbled }: { garbled: boolean }) {
  return garbled ? (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Check the text</span>
  ) : (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Ready</span>
  );
}
