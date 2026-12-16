import Link from "next/link";

export default function TemplateNotFound() {
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Checklist template not found</h1>
      <p className="text-sm text-zinc-600">The link may be wrong.</p>
      <Link href="/hr/templates" className="text-sm text-sky-800 hover:underline">
        ← Back to checklist templates
      </Link>
    </div>
  );
}
