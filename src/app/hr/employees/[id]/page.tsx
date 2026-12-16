import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import type { TaskStatus } from "@/generated/prisma/enums";
import { requireHr } from "@/lib/auth";
import { isOverdue, progressPercent } from "@/lib/checklist";
import { formatDateOnly, todayInJapan } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { getEmployeeDetail } from "@/lib/employees";
import { EmployeeForm } from "@/components/employee-form";
import { LANGUAGE_LABEL, ProgressBar, TableSkeleton, TaskStatusBadge } from "@/components/ui";
import { signInStatus } from "@/lib/sessions";
import { listEscalations } from "@/lib/chat";
import { listHrPeople } from "@/lib/hr-team";
import { ESCALATION_LABEL, formatJst } from "@/lib/inbox";
import { SignInLinkPanel } from "@/components/sign-in-link";
import { changeTaskStatusAction, createSignInLinkAction, setEmployeeStatusAction, updateEmployeeAction } from "../actions";

export default function EmployeePage({ params, searchParams }: PageProps<"/hr/employees/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/hr/employees" className="text-sm text-sky-800 hover:underline">
        ← Employees
      </Link>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <EmployeeDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Buttons offered for each task status (the rules themselves live in applyStatusChange). */
const NEXT_ACTIONS: Record<TaskStatus, { to: TaskStatus; label: string }[]> = {
  TODO: [
    { to: "IN_PROGRESS", label: "Start" },
    { to: "DONE", label: "Done" },
    { to: "SKIPPED", label: "Skip" },
  ],
  IN_PROGRESS: [
    { to: "DONE", label: "Done" },
    { to: "TODO", label: "Back to to-do" },
  ],
  DONE: [{ to: "TODO", label: "Reopen" }],
  SKIPPED: [{ to: "TODO", label: "Restore" }],
};

async function EmployeeDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/hr/employees/[id]">["params"];
  searchParams: PageProps<"/hr/employees/[id]">["searchParams"];
}) {
  await connection();
  const me = await requireHr();
  const { id } = await params;
  const { created } = await searchParams;
  const employee = await getEmployeeDetail(getDb(), id);
  if (!employee) notFound();

  const today = todayInJapan();
  const archived = employee.status === "ARCHIVED";
  const overdueCount = employee.tasks.filter((t) => isOverdue(t, today)).length;
  const signIn = employee.userId ? await signInStatus(getDb(), employee.userId) : null;
  // Only the questions sent to you: others' questions are theirs to see.
  const [escalations, hrPeople] = await Promise.all([listEscalations(getDb(), employee.id, me.id), listHrPeople(getDb())]);
  const openEscalations = escalations.filter((e) => e.status === "OPEN").length;

  return (
    <div className="space-y-8">
      {created && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {employee.fullName} was added with {employee.tasks.length} checklist tasks.
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">
            {employee.fullName}
            {archived && <span className="ml-3 rounded-full bg-zinc-200 px-2 py-0.5 align-middle text-xs font-medium text-zinc-700">Archived</span>}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {employee.email} · {employee.nationality} · {employee.municipality}, {employee.prefecture} · starts{" "}
            {formatDateOnly(employee.startDate)} · {LANGUAGE_LABEL[employee.preferredLanguage]}
          </p>
          <p className="mt-1 text-sm text-zinc-600" data-testid="hr-contact">
            HR contact: <span className="font-medium text-zinc-800">{employee.hrContact?.name ?? "none"}</span>
            {employee.hrContact?.id === me.id && " (you)"}
          </p>
          <div className="mt-3 flex items-center gap-4">
            <ProgressBar percent={progressPercent(employee.tasks)} />
            {overdueCount > 0 && <span className="text-sm font-medium text-red-700">{overdueCount} overdue</span>}
          </div>
        </div>
        <form action={setEmployeeStatusAction.bind(null, employee.id, archived ? "ACTIVE" : "ARCHIVED")}>
          <button type="submit" className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:bg-zinc-50">
            {archived ? "Restore to active" : "Archive"}
          </button>
        </form>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Their questions for you{" "}
          {openEscalations > 0 && (
            <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-medium text-amber-800">{openEscalations} open</span>
          )}
        </h2>
        {escalations.length === 0 ? (
          <p className="text-sm text-zinc-600">
            {employee.fullName} hasn&apos;t sent you any questions. Questions they sent to colleagues are in those
            colleagues&apos; lists.
          </p>
        ) : (
          <ul className="max-w-3xl space-y-2" data-testid="escalations">
            {escalations.map((e) => {
              const asked = e.conversation?.messages.filter((m) => m.createdAt <= e.createdAt).at(-1)?.content;
              return (
                <li key={e.id} className="rounded-lg border border-zinc-200 bg-white p-4 text-sm">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">{ESCALATION_LABEL[e.reason] ?? e.reason}</span>
                    <span className="tabular-nums">{formatJst(e.createdAt)}</span>
                    <span>{e.status === "OPEN" ? "Open" : "Closed"}</span>
                    {e.hrReply && <span className="text-emerald-700">Replied</span>}
                    <Link href={`/hr/inbox/${e.id}`} className="ml-auto text-sky-800 hover:underline">
                      {e.status === "OPEN" ? "Reply →" : "Open →"}
                    </Link>
                  </div>
                  <p className="mt-2 text-zinc-800">{e.summary}</p>
                  {asked && asked !== e.summary && (
                    <p className="mt-2 border-l-2 border-zinc-200 pl-3 text-zinc-600">
                      <span className="text-xs text-zinc-500">They asked: </span>
                      {asked}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {signIn && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Sign-in</h2>
          <div className="max-w-3xl rounded-lg border border-zinc-200 bg-white p-4">
            <SignInLinkPanel
              action={createSignInLinkAction.bind(null, employee.id)}
              hasPassword={signIn.hasPassword}
              pendingLinkExpiresAt={signIn.pendingLinkExpiresAt?.toISOString() ?? null}
              disabled={archived}
            />
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Checklist</h2>
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Due</th>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {employee.tasks.map((task) => (
                <tr key={task.id} className={isOverdue(task, today) ? "bg-red-50/40" : undefined}>
                  <td className="px-4 py-3 tabular-nums">{formatDateOnly(task.dueDate)}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{task.titleEn}</div>
                    <div className="text-xs text-zinc-500">{task.titleJa}</div>
                    {task.article && <div className="mt-1 text-xs text-sky-800">Guide: {task.article.titleEn}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <TaskStatusBadge status={task.status} overdue={isOverdue(task, today)} />
                    {task.completedAt && (
                      <div className="mt-1 text-xs text-zinc-500">completed {formatDateOnly(task.completedAt)}</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {NEXT_ACTIONS[task.status].map((a) => (
                        <form key={a.to} action={changeTaskStatusAction.bind(null, task.id, a.to)}>
                          <button
                            type="submit"
                            className="rounded border border-zinc-300 px-2 py-0.5 text-xs hover:bg-zinc-50"
                          >
                            {a.label}
                          </button>
                        </form>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Details</h2>
        <p className="text-sm text-zinc-600">
          Changing dates or dependents updates the checklist: new tasks are added, deadlines of unfinished tasks move,
          and untouched tasks that no longer apply are removed.
        </p>
        <div className="max-w-3xl rounded-lg border border-zinc-200 bg-white p-6">
          <EmployeeForm
            action={updateEmployeeAction.bind(null, employee.id)}
            submitLabel="Save changes"
            defaults={{
              fullName: employee.fullName,
              email: employee.email,
              nationality: employee.nationality,
              department: employee.department ?? "",
              startDate: formatDateOnly(employee.startDate),
              moveInDate: employee.moveInDate ? formatDateOnly(employee.moveInDate) : "",
              visaType: employee.visaType,
              prefecture: employee.prefecture,
              municipality: employee.municipality,
              hasDependents: employee.hasDependents,
              preferredLanguage: employee.preferredLanguage,
              hrContactId: employee.hrContactId ?? "",
            }}
            hrPeople={hrPeople}
          />
        </div>
      </section>
    </div>
  );
}
