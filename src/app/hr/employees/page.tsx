import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { formatDateOnly, todayInJapan } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { listEmployees, parseListFilters } from "@/lib/employees";
import { LANGUAGE_LABEL, ProgressBar, TableSkeleton } from "@/components/ui";

export default function EmployeesPage({ searchParams }: PageProps<"/hr/employees">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Employees</h1>
        <Link
          href="/hr/employees/new"
          className="rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800"
        >
          Add new hire
        </Link>
      </div>
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <EmployeeList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EmployeeList({ searchParams }: { searchParams: PageProps<"/hr/employees">["searchParams"] }) {
  await connection();
  await requireHr();
  const filters = parseListFilters(await searchParams);
  const today = todayInJapan();
  const rows = await listEmployees(getDb(), filters, today);
  const exportQuery = new URLSearchParams({
    status: filters.status,
    ...(filters.overdueOnly ? { overdue: "1" } : {}),
    ...(filters.q ? { q: filters.q } : {}),
  });

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-zinc-200 bg-white p-4" role="search">
        <label className="text-sm">
          <span className="block text-zinc-600">Search</span>
          <input
            name="q"
            defaultValue={filters.q}
            placeholder="Name, email, nationality, city…"
            className="mt-1 w-64 rounded-md border border-zinc-300 px-3 py-1.5 text-sm"
          />
        </label>
        <label className="text-sm">
          <span className="block text-zinc-600">Status</span>
          <select name="status" defaultValue={filters.status} className="mt-1 rounded-md border border-zinc-300 px-3 py-1.5 text-sm">
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
            <option value="ALL">All</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-1.5 text-sm">
          <input type="checkbox" name="overdue" value="1" defaultChecked={filters.overdueOnly} className="h-4 w-4" />
          Only with overdue tasks
        </label>
        <button type="submit" className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:bg-zinc-50">
          Apply
        </button>
        <a
          href={`/hr/employees/export?${exportQuery}`}
          className="ml-auto rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:bg-zinc-50"
        >
          Export CSV
        </a>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-600">
          No employees match these filters.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Start date</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">Overdue</th>
                <th className="px-4 py-3">Next task</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3">
                    <Link href={`/hr/employees/${r.id}`} className="font-medium text-sky-800 hover:underline">
                      {r.fullName}
                    </Link>
                    <div className="text-xs text-zinc-500">
                      {r.nationality} · {LANGUAGE_LABEL[r.preferredLanguage] ?? r.preferredLanguage}
                      {r.status === "ARCHIVED" && " · Archived"}
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{formatDateOnly(r.startDate)}</td>
                  <td className="px-4 py-3">
                    {r.municipality}, {r.prefecture}
                  </td>
                  <td className="px-4 py-3">
                    <ProgressBar percent={r.progress} />
                    <div className="text-xs text-zinc-500">
                      {r.doneCount} of {r.totalCount} tasks
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {r.overdueCount > 0 ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">{r.overdueCount}</span>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {r.nextTask ? (
                      <>
                        <div>{r.nextTask.titleEn}</div>
                        <div className="text-xs tabular-nums text-zinc-500">due {formatDateOnly(r.nextTask.dueDate)}</div>
                      </>
                    ) : (
                      <span className="text-zinc-400">All done</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-zinc-500">
        {rows.length} {rows.length === 1 ? "employee" : "employees"} · Overdue is judged by today&apos;s date in Japan ({formatDateOnly(today)}).
      </p>
    </div>
  );
}
