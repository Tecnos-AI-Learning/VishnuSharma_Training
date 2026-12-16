import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ESCALATION_LABEL, formatJst, listInbox, parseInboxFilter, type InboxFilter } from "@/lib/inbox";
import { TableSkeleton } from "@/components/ui";

export default function InboxPage({ searchParams }: PageProps<"/hr/inbox">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Questions for HR</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Questions the assistant passed to HR: visa, pay, harassment and health questions, and anything the guides and
          company documents don&apos;t answer. Your reply appears in the hire&apos;s chat.
        </p>
      </div>
      <Suspense fallback={<TableSkeleton rows={5} />}>
        <InboxList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const FILTERS: { value: InboxFilter; label: string }[] = [
  { value: "OPEN", label: "Open" },
  { value: "CLOSED", label: "Closed" },
  { value: "ALL", label: "All" },
];

const EMPTY: Record<InboxFilter, string> = {
  OPEN: "No open questions. Everything the assistant passed to HR has been handled.",
  CLOSED: "No closed questions yet.",
  ALL: "The assistant hasn't passed any questions to HR yet.",
};

async function InboxList({ searchParams }: { searchParams: PageProps<"/hr/inbox">["searchParams"] }) {
  await connection();
  await requireHr();
  const filter = parseInboxFilter((await searchParams).status);
  const items = await listInbox(getDb(), filter);

  return (
    <div className="space-y-4">
      <nav className="flex gap-2 text-sm" aria-label="Filter questions">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value === "OPEN" ? "/hr/inbox" : `/hr/inbox?status=${f.value}`}
            aria-current={f.value === filter ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${f.value === filter ? "border-sky-700 bg-sky-700 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"}`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-zinc-300 bg-white p-4 text-sm text-zinc-600">{EMPTY[filter]}</p>
      ) : (
        <ul className="space-y-2" data-testid="inbox">
          {items.map((e) => (
            <li key={e.id}>
              <Link href={`/hr/inbox/${e.id}`} className="block rounded-lg border border-zinc-200 bg-white p-4 text-sm hover:border-sky-300">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span className="font-semibold text-zinc-900">{e.employee.fullName}</span>
                  {e.employee.status === "ARCHIVED" && <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-zinc-700">Archived</span>}
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">{ESCALATION_LABEL[e.reason] ?? e.reason}</span>
                  <span className="tabular-nums">{formatJst(e.createdAt)}</span>
                  {e.status === "OPEN" ? (
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 font-medium text-sky-800">Open</span>
                  ) : (
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-600">Closed</span>
                  )}
                  {e.newMessage ? (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 font-medium text-white" data-testid="new-message">
                      New message
                    </span>
                  ) : (
                    e.replied && <span className="text-emerald-700">Replied</span>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-zinc-800">{e.question ?? e.summary}</p>
                {e.question && e.question !== e.summary && <p className="mt-1 line-clamp-1 text-xs text-zinc-500">Summary: {e.summary}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
