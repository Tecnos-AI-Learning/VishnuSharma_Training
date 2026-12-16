import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { KIND_LABEL } from "@/lib/documents/extract";
import { formatBytes, getDocument, kindOfMime } from "@/lib/documents/store";
import { ConfirmButton, DocumentUploadForm } from "@/components/document-upload-form";
import { DocumentStatus, LANGUAGE_LABEL, TableSkeleton } from "@/components/ui";
import { deleteDocumentAction, replaceDocumentAction } from "../actions";

export default function DocumentPage({ params, searchParams }: PageProps<"/hr/documents/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/hr/documents" className="text-sm text-sky-800 hover:underline">
        ← Company documents
      </Link>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <DocumentDetail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const SAVED_MESSAGE: Record<string, string> = {
  uploaded: "Document uploaded. The assistant can use it from now on.",
  replaced: "New version uploaded. The assistant now uses this version.",
};

/** Sections shown in the preview; the rest are summarised as a count. */
const PREVIEW_SECTIONS = 40;

async function DocumentDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/hr/documents/[id]">["params"];
  searchParams: PageProps<"/hr/documents/[id]">["searchParams"];
}) {
  await connection();
  await requireHr();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const doc = await getDocument(getDb(), id);
  if (!doc) notFound();
  const notice = typeof saved === "string" ? SAVED_MESSAGE[saved] : undefined;
  const shown = doc.chunks.slice(0, PREVIEW_SECTIONS);

  return (
    <div className="space-y-6">
      {notice && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{doc.title}</h1>
          <p className="mt-1 text-sm text-zinc-600">
            {doc.filename} · {KIND_LABEL[kindOfMime(doc.mimeType)]} · {formatBytes(doc.sizeBytes)} · {LANGUAGE_LABEL[doc.language]} ·{" "}
            uploaded {doc.updatedAt.toLocaleDateString("en-CA", { timeZone: "Asia/Tokyo" })}
            {doc.uploadedBy ? ` by ${doc.uploadedBy.name}` : ""}
          </p>
        </div>
        <DocumentStatus garbled={doc.garbled} />
      </div>

      {doc.garbled && (
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Parts of this text look garbled, which happens with some PDFs (often Japanese ones). The assistant can&apos;t
          answer well from garbled text. Upload the Word version, or a PDF exported again from it, using
          &quot;Replace the file&quot; below.
        </p>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">What the assistant reads</h2>
          <p className="text-sm text-zinc-600">
            The text read from the file, in {doc.chunks.length} {doc.chunks.length === 1 ? "section" : "sections"}. Check
            that it reads cleanly; if words are missing or jumbled, replace the file with a cleaner version.
          </p>
        </div>
        <ol className="max-h-[32rem] space-y-3 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-4" data-testid="document-preview">
          {shown.map((c) => (
            <li key={c.ordinal} className="border-b border-zinc-100 pb-3 last:border-0 last:pb-0">
              <p className="text-xs font-medium text-zinc-500">
                Section {c.ordinal + 1}
                {c.heading ? ` · ${c.heading}` : ""}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-800" lang={doc.language}>
                {c.text}
              </p>
            </li>
          ))}
          {doc.chunks.length > shown.length && (
            <li className="text-sm text-zinc-500">…and {doc.chunks.length - shown.length} more sections.</li>
          )}
        </ol>
      </section>

      <section className="rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="text-lg font-semibold">Replace the file</h2>
        <p className="mb-4 mt-1 text-sm text-zinc-600">
          Upload a new version when the policy changes. The old text is replaced; past answers keep the quotes they showed.
        </p>
        <DocumentUploadForm
          action={replaceDocumentAction.bind(null, doc.id)}
          submitLabel="Upload new version"
          titleHint={`Leave blank to keep "${doc.title}"`}
          defaultLanguage={doc.language}
        />
      </section>

      <section className="rounded-lg border border-red-200 bg-white p-6">
        <h2 className="text-lg font-semibold">Delete</h2>
        <p className="mb-4 mt-1 text-sm text-zinc-600">The assistant stops using this document straight away.</p>
        <form action={deleteDocumentAction.bind(null, doc.id)}>
          <ConfirmButton
            label="Delete document"
            confirmText={`Delete "${doc.title}"? The assistant will stop using it.`}
            className="rounded-md border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
          />
        </form>
      </section>
    </div>
  );
}
