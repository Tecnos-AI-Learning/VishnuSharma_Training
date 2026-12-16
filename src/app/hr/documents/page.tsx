import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { KIND_LABEL } from "@/lib/documents/extract";
import { formatBytes, kindOfMime, listDocuments } from "@/lib/documents/store";
import { DocumentUploadForm } from "@/components/document-upload-form";
import { DocumentStatus, LANGUAGE_LABEL, TableSkeleton } from "@/components/ui";
import { uploadDocumentAction } from "./actions";

export default function DocumentsPage({ searchParams }: PageProps<"/hr/documents">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Company documents</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Upload your company&apos;s own policies and handbooks. The assistant searches them together with the guides
          and quotes them in its answers. Hires see only those quotes, never the whole file. Don&apos;t upload anything
          every hire shouldn&apos;t read, such as salary tables or personal details.
        </p>
      </div>

      <section className="rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Upload a document</h2>
        <DocumentUploadForm action={uploadDocumentAction} submitLabel="Upload" titleHint="Made from the file name if left blank" />
        <p className="mt-4 text-xs text-zinc-500">
          Scanned PDFs (pictures of pages) can&apos;t be read; upload the Word file or a PDF exported from it instead.
          A document is found by questions in its own language, so a Japanese policy answers Japanese questions best.
        </p>
      </section>

      <Suspense fallback={<TableSkeleton rows={4} />}>
        <DocumentList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const SAVED_MESSAGE: Record<string, string> = { deleted: "Document deleted. The assistant no longer uses it." };

async function DocumentList({ searchParams }: { searchParams: PageProps<"/hr/documents">["searchParams"] }) {
  await connection();
  await requireHr();
  const { saved } = await searchParams;
  const docs = await listDocuments(getDb());
  const notice = typeof saved === "string" ? SAVED_MESSAGE[saved] : undefined;

  return (
    <section className="space-y-3">
      {notice && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {notice}
        </p>
      )}
      <h2 className="text-lg font-semibold">
        Uploaded <span className="text-sm font-normal text-zinc-500">({docs.length})</span>
      </h2>
      {docs.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 bg-white p-4 text-sm text-zinc-600">
          No documents yet. The assistant currently answers from the guides only.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm" data-testid="documents-table">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
              <tr>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Language</th>
                <th className="px-4 py-3">Sections</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {docs.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3">
                    <Link href={`/hr/documents/${d.id}`} className="font-medium text-sky-800 hover:underline">
                      {d.title}
                    </Link>
                    <div className="text-xs text-zinc-500">{d.filename}</div>
                  </td>
                  <td className="px-4 py-3">
                    {KIND_LABEL[kindOfMime(d.mimeType)]}
                    <div className="text-xs text-zinc-500">{formatBytes(d.sizeBytes)}</div>
                  </td>
                  <td className="px-4 py-3">{LANGUAGE_LABEL[d.language]}</td>
                  <td className="px-4 py-3 tabular-nums">{d.sections}</td>
                  <td className="px-4 py-3">
                    {d.updatedAt.toLocaleDateString("en-CA", { timeZone: "Asia/Tokyo" })}
                    <div className="text-xs text-zinc-500">{d.uploadedBy?.name ?? "—"}</div>
                  </td>
                  <td className="px-4 py-3">
                    <DocumentStatus garbled={d.garbled} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

