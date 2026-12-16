// The chat screen: past conversations on the left, the messages and question box on the right.
import Link from "next/link";
import type { ChatMessage } from "@/lib/chat";
import { MAX_QUESTION_CHARS } from "@/lib/chat";
import type { Locale } from "@/lib/portal";
import { portalText } from "@/lib/portal-text";
import { Markdown } from "@/components/markdown";
import { ChatComposer, type HrOption } from "@/components/chat-composer";
import { askAction, sendAnswerToHrAction } from "@/app/me/actions";

export function ChatView({
  locale,
  conversations,
  current,
  hr,
}: {
  locale: Locale;
  /** The HR team and the hire's HR contact, for the "send to HR" picker. */
  hr: { hrPeople: HrOption[]; hrContactId: string | null };
  conversations: { id: string; title: string | null; hrReplied?: boolean }[];
  current: { id: string; messages: ChatMessage[]; defaultTo?: "assistant" | "hr"; hrId?: string | null } | null;
}) {
  const t = portalText(locale);
  const messages = current?.messages ?? [];

  return (
    <div className="grid gap-6 md:grid-cols-[14rem_1fr]" lang={locale}>
      <aside className="space-y-3">
        <Link
          href="/me/chat"
          className="block rounded-md bg-sky-700 px-3 py-2 text-center text-sm font-semibold text-white hover:bg-sky-800"
        >
          + {t.newChat}
        </Link>
        <h2 className="text-xs font-medium uppercase tracking-wide text-zinc-500">{t.pastChats}</h2>
        {conversations.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.noChats}</p>
        ) : (
          <ul className="space-y-1">
            {conversations.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/me/chat/${c.id}`}
                  aria-current={c.id === current?.id ? "page" : undefined}
                  className={`block truncate rounded-md px-2 py-1.5 text-sm ${c.id === current?.id ? "bg-sky-100 font-medium text-sky-900" : "text-zinc-700 hover:bg-zinc-100"}`}
                >
                  {c.title ?? "…"}
                  {c.hrReplied && (
                    <span className="mt-0.5 block text-xs font-medium text-emerald-700" data-testid="hr-replied">
                      ● {t.hrReplied}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="min-w-0 space-y-4">
        {messages.length === 0 && (
          <div>
            <h1 className="text-2xl font-semibold">{t.chatTitle}</h1>
            <p className="mt-1 text-sm text-zinc-600">{t.chatIntro}</p>
          </div>
        )}

        <ol className="space-y-4">
          {messages.map((m, i) =>
            m.role === "USER" ? (
              <li key={m.id} className="flex flex-col items-end gap-1" data-testid={m.sentToHr ? "message-to-hr" : undefined}>
                {m.sentToHr && <span className="text-xs font-medium text-emerald-800">{t.toHrTag}</span>}
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-4 py-2 text-sm text-white ${m.sentToHr ? "bg-emerald-700" : "bg-sky-700"}`}>
                  <span className="sr-only">{t.you}: </span>
                  {m.content}
                </div>
                {m.sentToHr && i === messages.length - 1 && (
                  <p role="note" className="text-xs text-emerald-800">
                    {t.sentToHrNote}
                  </p>
                )}
              </li>
            ) : m.role === "HR" ? (
              <li key={m.id} className="max-w-[95%] space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4" data-testid="hr-message">
                <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">
                  {t.hrReply}
                  {m.authorName ? ` · ${m.authorName}` : ""}
                </p>
                <p className="whitespace-pre-wrap text-sm text-zinc-900">{m.content}</p>
              </li>
            ) : (
              <li key={m.id} className="max-w-[95%] space-y-3 rounded-lg border border-zinc-200 bg-white p-4" data-testid="assistant-message">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{t.assistant}</p>
                <Markdown source={m.content} />
                {m.citations.length > 0 && (
                  <div className="space-y-2 border-t border-zinc-100 pt-3">
                    <p className="text-xs font-medium text-zinc-500">{t.sources}</p>
                    <ul className="space-y-2">
                      {m.citations.map((c, i) => (
                        <li key={i} className="text-sm">
                          <blockquote className="border-l-2 border-sky-300 pl-3 text-zinc-700">{c.quote}</blockquote>
                          {c.slug ? (
                            <Link href={`/me/guides/${c.slug}`} className="mt-1 inline-block pl-3 text-xs text-sky-800 hover:underline">
                              {t.openGuide}: {c.title} →
                            </Link>
                          ) : (
                            <p className="mt-1 pl-3 text-xs text-zinc-500" data-testid="document-citation">
                              {t.companyDocument}: {c.title}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {m.escalated ? (
                  <p role="note" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    {t.sentToHr}
                  </p>
                ) : (
                  <form action={sendAnswerToHrAction.bind(null, m.id)} className="border-t border-zinc-100 pt-2">
                    <button type="submit" className="text-xs text-zinc-500 underline-offset-2 hover:text-emerald-800 hover:underline">
                      {t.sendAnswerToHr}
                    </button>
                  </form>
                )}
              </li>
            ),
          )}
        </ol>

        <ChatComposer
          key={`${current?.id ?? "new"}:${current?.defaultTo ?? "assistant"}:${current?.hrId ?? ""}`}
          defaultTo={current?.defaultTo ?? "assistant"}
          hrPeople={hr.hrPeople}
          hrContactId={hr.hrContactId}
          defaultHrId={current?.hrId ?? hr.hrContactId}
          action={askAction.bind(null, current?.id ?? null)}
          maxLength={MAX_QUESTION_CHARS}
          showSuggestions={messages.length === 0}
          lang={locale}
          text={{
            placeholder: t.placeholder,
            send: t.send,
            thinking: t.thinking,
            you: t.you,
            disclaimer: t.disclaimer,
            suggestionsTitle: t.suggestionsTitle,
            suggestions: t.suggestions,
            sendTo: t.sendTo,
            toAssistant: t.toAssistant,
            toHr: t.toHr,
            placeholderHr: t.placeholderHr,
            hrNote: t.hrNote,
            sending: t.sending,
            toHrTag: t.toHrTag,
            hrPerson: t.hrPerson,
            yourContact: t.yourContact,
          }}
        />
      </section>
    </div>
  );
}
