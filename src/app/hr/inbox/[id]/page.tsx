import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { parseCitations } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { listHrPeople } from "@/lib/hr-team";
import { ESCALATION_LABEL, formatJst, getInboxItem, MAX_REPLY_CHARS, sentByHire } from "@/lib/inbox";
import { Markdown } from "@/components/markdown";
import { ForwardForm, ReplyForm } from "@/components/reply-form";
import { LANGUAGE_LABEL, TableSkeleton } from "@/components/ui";
import { forwardAction, replyAction, setEscalationStatusAction } from "../actions";

export default function InboxItemPage({ params, searchParams }: PageProps<"/hr/inbox/[id]">) {
  return (
    <div className="max-w-4xl space-y-6">
      <Link href="/hr/inbox" className="text-sm text-sky-800 hover:underline">
        ← Questions for you
      </Link>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <InboxItem params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const SAVED_MESSAGE: Record<string, string> = {
  replied: "Reply sent. It's in the hire's chat now.",
  "replied-closed": "Reply sent and the question closed.",
};

async function InboxItem({
  params,
  searchParams,
}: {
  params: PageProps<"/hr/inbox/[id]">["params"];
  searchParams: PageProps<"/hr/inbox/[id]">["searchParams"];
}) {
  await connection();
  const me = await requireHr();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const [item, people] = await Promise.all([getInboxItem(getDb(), id, me.id), listHrPeople(getDb())]);
  const colleagues = people.filter((p) => p.id !== me.id);
  if (!item) notFound();
  const open = item.status === "OPEN";
  const notice = typeof saved === "string" ? SAVED_MESSAGE[saved] : undefined;
  const messages = item.conversation?.messages ?? [];

  return (
    <div className="space-y-6">
      {notice && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">{ESCALATION_LABEL[item.reason] ?? item.reason}</span>
            {open ? (
              <span className="rounded-full bg-sky-100 px-2 py-0.5 font-medium text-sky-800">Open</span>
            ) : (
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-600">
                Closed{item.closedAt ? ` ${formatJst(item.closedAt)}` : ""}
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-semibold">{item.question ?? item.summary}</h1>
          <p className="mt-1 text-sm text-zinc-600">
            From{" "}
            <Link href={`/hr/employees/${item.employee.id}`} className="text-sky-800 hover:underline">
              {item.employee.fullName}
            </Link>{" "}
            ({item.employee.email}) · asked {formatJst(item.createdAt)} (Japan time) · prefers {LANGUAGE_LABEL[item.employee.preferredLanguage]}
            {item.employee.status === "ARCHIVED" && " · archived, can't sign in"}
          </p>
        </div>
        <form action={setEscalationStatusAction.bind(null, item.id, open ? "CLOSED" : "OPEN")}>
          <button type="submit" className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:bg-zinc-50">
            {open ? "Close without replying" : "Reopen"}
          </button>
        </form>
      </div>

      <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-amber-800">
          {sentByHire(item.reason) ? `${item.employee.fullName} sent this to HR` : "Assistant's summary for HR"}
        </p>
        <p className="mt-1 text-zinc-900">{item.summary}</p>
        <p className="mt-2 text-xs text-zinc-500">Newer messages from the hire are at the bottom of the conversation.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Conversation</h2>
        {messages.length === 0 ? (
          <p className="text-sm text-zinc-600">The conversation is no longer available.</p>
        ) : (
          <ol className="space-y-3" data-testid="hr-transcript">
            {messages.map((m) => {
              const isThis = m.role === "USER" && m.content === item.question;
              return (
                <li
                  key={m.id}
                  className={`rounded-lg border p-3 text-sm ${
                    m.role === "USER" ? "border-sky-200 bg-sky-50" : m.role === "HR" ? "border-emerald-200 bg-emerald-50" : "border-zinc-200 bg-white"
                  } ${isThis ? "ring-2 ring-amber-300" : ""}`}
                >
                  <p className="mb-1 text-xs font-medium text-zinc-500">
                    {m.role === "USER" ? item.employee.fullName : m.role === "HR" ? `HR${m.author ? ` · ${m.author.name}` : ""}` : "Assistant"} ·{" "}
                    {formatJst(m.createdAt)}
                  </p>
                  {m.role === "ASSISTANT" ? (
                    <>
                      <Markdown source={m.content} />
                      {parseCitations(m.citations).map((c, i) => (
                        <blockquote key={i} className="mt-2 border-l-2 border-sky-300 pl-3 text-xs text-zinc-600">
                          {c.quote} <span className="text-zinc-400">({c.title})</span>
                        </blockquote>
                      ))}
                    </>
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {item.conversation && (
        <section className="rounded-lg border border-zinc-200 bg-white p-6">
          <h2 className="mb-3 text-lg font-semibold">Reply</h2>
          <ReplyForm action={replyAction.bind(null, item.id)} maxLength={MAX_REPLY_CHARS} hireName={item.employee.fullName} open={open} />
        </section>
      )}

      {colleagues.length > 0 && (
        <section className="rounded-lg border border-zinc-200 bg-white p-6">
          <h2 className="text-lg font-semibold">Forward to a colleague</h2>
          <p className="mb-3 mt-1 text-sm text-zinc-600">
            For example before a holiday. It leaves your list and opens in theirs; {item.employee.fullName}&apos;s later
            messages in this conversation go to them too.
          </p>
          <ForwardForm action={forwardAction.bind(null, item.id)} colleagues={colleagues} />
        </section>
      )}
    </div>
  );
}
