import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { CATEGORY_LABEL, describeTiming, listTemplates } from "@/lib/templates";
import { TableSkeleton } from "@/components/ui";
import { moveTemplateAction, setTemplateActiveAction } from "./actions";

export default function TemplatesPage({ searchParams }: PageProps<"/hr/templates">) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Checklist templates</h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">
            Every new hire&apos;s checklist is generated from the active templates below, in this order. Changes apply
            to new hires; existing hires keep their copy of each task.
          </p>
        </div>
        <Link
          href="/hr/templates/new"
          className="rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800"
        >
          Add template
        </Link>
      </div>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <TemplateList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function TemplateList({ searchParams }: { searchParams: PageProps<"/hr/templates">["searchParams"] }) {
  await connection();
  await requireHr();
  const { saved } = await searchParams;
  const groups = await listTemplates(getDb());

  return (
    <div className="space-y-8">
      {(saved === "created" || saved === "updated") && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {saved === "created" ? "Template added." : "Template saved."}
        </p>
      )}
      {groups.map(({ category, templates }) => (
        <section key={category} className="space-y-3">
          <h2 className="text-lg font-semibold">
            {CATEGORY_LABEL[category]} <span className="text-sm font-normal text-zinc-500">({templates.length})</span>
          </h2>
          {templates.length === 0 ? (
            <p className="rounded-lg border border-dashed border-zinc-300 bg-white p-4 text-sm text-zinc-600">
              No templates in this category.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
                  <tr>
                    <th className="w-20 px-4 py-3">Order</th>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Guide</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {templates.map((t, i) => (
                    <tr key={t.id} className={t.active ? undefined : "bg-zinc-50 text-zinc-500"}>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <form action={moveTemplateAction.bind(null, t.id, "up")}>
                            <button
                              type="submit"
                              disabled={i === 0}
                              aria-label={`Move "${t.titleEn}" up`}
                              className="rounded border border-zinc-300 px-2 py-0.5 text-xs hover:bg-zinc-50 disabled:opacity-30"
                            >
                              ↑
                            </button>
                          </form>
                          <form action={moveTemplateAction.bind(null, t.id, "down")}>
                            <button
                              type="submit"
                              disabled={i === templates.length - 1}
                              aria-label={`Move "${t.titleEn}" down`}
                              className="rounded border border-zinc-300 px-2 py-0.5 text-xs hover:bg-zinc-50 disabled:opacity-30"
                            >
                              ↓
                            </button>
                          </form>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/hr/templates/${t.id}`} className="font-medium text-sky-800 hover:underline">
                          {t.titleEn}
                        </Link>
                        <div className="text-xs text-zinc-500" lang="ja">
                          {t.titleJa}
                        </div>
                        {t.requiresDependents && (
                          <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                            Family only
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">{describeTiming(t.offsetDays, t.offsetFrom)}</td>
                      <td className="px-4 py-3">{t.article?.titleEn ?? <span className="text-zinc-400">—</span>}</td>
                      <td className="px-4 py-3">
                        {t.active ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Active</span>
                        ) : (
                          <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-700">Inactive</span>
                        )}
                        <div className="mt-1 text-xs text-zinc-500">
                          {t._count.tasks} {t._count.tasks === 1 ? "hire has" : "hires have"} it
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <form action={setTemplateActiveAction.bind(null, t.id, !t.active)}>
                          <button type="submit" className="rounded border border-zinc-300 px-2 py-0.5 text-xs hover:bg-zinc-50">
                            {t.active ? "Deactivate" : "Activate"}
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
