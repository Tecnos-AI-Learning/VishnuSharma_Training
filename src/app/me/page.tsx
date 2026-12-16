import Link from "next/link";
import { Suspense } from "react";
import type { TaskStatus } from "@/generated/prisma/enums";
import { requireEmployee } from "@/lib/auth";
import { isOverdue, progressPercent } from "@/lib/checklist";
import { formatDateOnly, todayInJapan } from "@/lib/dates";
import { listConversations } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { getMyChecklist, pick, type EmployeeTaskStatus } from "@/lib/portal";
import { portalText } from "@/lib/portal-text";
import { ProgressBar, TableSkeleton } from "@/components/ui";
import { changeMyTaskAction } from "./actions";

export default function MyChecklistPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <MyChecklist />
    </Suspense>
  );
}

type T = ReturnType<typeof portalText>;
const BUTTONS: Record<TaskStatus, { to: EmployeeTaskStatus; label: (t: T) => string; primary?: boolean }[]> = {
  TODO: [
    { to: "DONE", label: (t) => t.markDone, primary: true },
    { to: "IN_PROGRESS", label: (t) => t.start },
  ],
  IN_PROGRESS: [
    { to: "DONE", label: (t) => t.markDone, primary: true },
    { to: "TODO", label: (t) => t.notStarted },
  ],
  DONE: [{ to: "TODO", label: (t) => t.reopen }],
  SKIPPED: [],
};
const STATUS_STYLE: Record<TaskStatus, string> = {
  TODO: "bg-zinc-100 text-zinc-700",
  IN_PROGRESS: "bg-sky-100 text-sky-800",
  DONE: "bg-emerald-100 text-emerald-800",
  SKIPPED: "bg-zinc-100 text-zinc-500",
};

async function MyChecklist() {
  const me = await requireEmployee();
  const t = portalText(me.locale);
  const data = await getMyChecklist(getDb(), me.employeeId);
  const tasks = data?.tasks ?? [];
  const today = todayInJapan();
  const counted = tasks.filter((x) => x.status !== "SKIPPED");
  const done = counted.filter((x) => x.status === "DONE").length;
  const overdue = tasks.filter((x) => isOverdue(x, today)).length;
  const replied = (await listConversations(getDb(), me.employeeId)).filter((c) => c.hrReplied);

  return (
    <div className="space-y-6" lang={me.locale}>
      {replied.length > 0 && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm" data-testid="hr-replies">
          <p className="font-medium text-emerald-900">{t.hrRepliedNotice}</p>
          <ul className="mt-2 space-y-1">
            {replied.map((c) => (
              <li key={c.id}>
                <Link href={`/me/chat/${c.id}`} className="text-sky-800 hover:underline">
                  {c.title ?? "…"} →
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h1 className="text-2xl font-semibold">{t.checklistTitle}</h1>
        <p className="mt-1 text-sm text-zinc-600">{t.checklistIntro}</p>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
          <ProgressBar percent={progressPercent(tasks)} />
          <span className="text-zinc-600">{t.progress(done, counted.length)}</span>
          {overdue > 0 && <span className="font-medium text-red-700">{t.overdueCount(overdue)}</span>}
        </div>
      </div>

      {tasks.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-600">{t.noTasks}</p>
      ) : (
        <ol className="space-y-3">
          {tasks.map((task) => {
            const late = isOverdue(task, today);
            const description = pick(task, "description", me.locale);
            return (
              <li
                key={task.id}
                className={`rounded-lg border bg-white p-4 ${late ? "border-red-200" : "border-zinc-200"} ${task.status === "DONE" || task.status === "SKIPPED" ? "opacity-75" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className={`font-medium ${task.status === "DONE" ? "text-zinc-500 line-through" : ""}`}>{pick(task, "title", me.locale)}</h2>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {t.due}: <span className="tabular-nums">{formatDateOnly(task.dueDate)}</span>
                      {late && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700">{t.overdue}</span>}
                    </p>
                    {description && <p className="mt-2 text-sm text-zinc-700">{description}</p>}
                    {task.article && (
                      <Link href={`/me/guides/${task.article.slug}`} className="mt-2 inline-block text-sm text-sky-800 hover:underline">
                        {t.readGuide}: {pick(task.article, "title", me.locale)} →
                      </Link>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[task.status]}`}>{t.status[task.status]}</span>
                    {task.status === "DONE" && task.completedAt && (
                      <span className="text-xs text-zinc-500">{t.completedOn(formatDateOnly(task.completedAt))}</span>
                    )}
                    {task.status === "SKIPPED" && <span className="text-xs text-zinc-500">{t.skippedNote}</span>}
                    <div className="flex gap-1">
                      {BUTTONS[task.status].map((b) => (
                        <form key={b.to} action={changeMyTaskAction.bind(null, task.id, b.to)}>
                          <button
                            type="submit"
                            className={
                              b.primary
                                ? "rounded-md bg-sky-700 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-800"
                                : "rounded-md border border-zinc-300 px-3 py-1 text-xs hover:bg-zinc-50"
                            }
                          >
                            {b.label(t)}
                          </button>
                        </form>
                      ))}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
