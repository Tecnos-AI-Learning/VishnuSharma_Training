import Link from "next/link";

export default function EmployeeNotFound() {
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Employee not found</h1>
      <p className="text-sm text-zinc-600">They may have been deleted, or the link is wrong.</p>
      <Link href="/hr/employees" className="text-sm text-sky-800 hover:underline">
        ← Back to employees
      </Link>
    </div>
  );
}
