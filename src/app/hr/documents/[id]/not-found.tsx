import Link from "next/link";

export default function DocumentNotFound() {
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">Document not found</h1>
      <p className="text-sm text-zinc-600">It may have been deleted.</p>
      <Link href="/hr/documents" className="text-sm text-sky-800 hover:underline">
        ← Company documents
      </Link>
    </div>
  );
}
