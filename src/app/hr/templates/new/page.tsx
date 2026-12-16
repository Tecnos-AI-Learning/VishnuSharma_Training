import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listArticleOptions } from "@/lib/templates";
import { TemplateForm } from "@/components/template-form";
import { TableSkeleton } from "@/components/ui";
import { createTemplateAction } from "../actions";

export default function NewTemplatePage() {
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/hr/templates" className="text-sm text-sky-800 hover:underline">
          ← Checklist templates
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Add checklist template</h1>
      </div>
      <div className="rounded-lg border border-zinc-200 bg-white p-6">
        <Suspense fallback={<TableSkeleton rows={5} />}>
          <NewTemplateForm />
        </Suspense>
      </div>
    </div>
  );
}

async function NewTemplateForm() {
  await connection();
  await requireHr();
  const articles = await listArticleOptions(getDb());
  return <TemplateForm action={createTemplateAction} articles={articles} submitLabel="Add template" />;
}
