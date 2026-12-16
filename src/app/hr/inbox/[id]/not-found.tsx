import Link from "next/link";

export default function InboxItemNotFound() {
  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">Question not found</h1>
      <p className="text-sm text-zinc-600">It may belong to a hire who was removed.</p>
      <Link href="/hr/inbox" className="text-sm text-sky-800 hover:underline">
        ← Questions for HR
      </Link>
    </div>
  );
}
