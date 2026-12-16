import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getTemplate, listArticleOptions } from "@/lib/templates";
import { TemplateForm } from "@/components/template-form";
import { TableSkeleton } from "@/components/ui";
import { updateTemplateAction } from "../actions";

export default function EditTemplatePage({ params }: PageProps<"/hr/templates/[id]">) {
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/hr/templates" className="text-sm text-sky-800 hover:underline">
        ← Checklist templates
      </Link>
      <Suspense fallback={<TableSkeleton rows={5} />}>
        <EditTemplate params={params} />
      </Suspense>
    </div>
  );
}

async function EditTemplate({ params }: { params: PageProps<"/hr/templates/[id]">["params"] }) {
  await connection();
  await requireHr();
  const { id } = await params;
  const db = getDb();
  const [template, articles] = await Promise.all([getTemplate(db, id), listArticleOptions(db)]);
  if (!template) notFound();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{template.titleEn}</h1>
        <p className="mt-1 text-xs text-zinc-500">
          Key: <code>{template.key}</code> (fixed, used to link hires&apos; tasks to this template)
        </p>
      </div>
      <div className="rounded-lg border border-zinc-200 bg-white p-6">
        <TemplateForm
          action={updateTemplateAction.bind(null, template.id)}
          articles={articles}
          submitLabel="Save template"
          defaults={{
            titleEn: template.titleEn,
            titleJa: template.titleJa,
            descriptionEn: template.descriptionEn,
            descriptionJa: template.descriptionJa,
            category: template.category,
            offsetDays: template.offsetDays,
            offsetFrom: template.offsetFrom,
            articleId: template.articleId ?? "",
            requiresDependents: template.requiresDependents,
            active: template.active,
          }}
        />
      </div>
    </div>
  );
}
