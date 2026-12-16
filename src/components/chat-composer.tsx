"use client";
// The question box at the bottom of the chat. While the assistant works it shows the question and a
// "thinking" line; after an error the question stays in the box so nothing is lost.
import { useActionState, useRef, useState } from "react";
import type { ChatFormState } from "@/app/me/actions";

type Action = (prev: ChatFormState, formData: FormData) => Promise<ChatFormState>;

export interface ComposerText {
  placeholder: string;
  send: string;
  thinking: string;
  you: string;
  disclaimer: string;
  suggestionsTitle: string;
  suggestions: readonly string[];
  sendTo: string;
  toAssistant: string;
  toHr: string;
  placeholderHr: string;
  hrNote: string;
  sending: string;
  toHrTag: string;
}

export function ChatComposer({
  action,
  text,
  maxLength,
  showSuggestions,
  lang,
  defaultTo = "assistant",
}: {
  action: Action;
  text: ComposerText;
  maxLength: number;
  showSuggestions: boolean;
  lang: string;
  /** Who the message goes to unless the hire switches: HR during a back-and-forth with HR. */
  defaultTo?: "assistant" | "hr";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [asked, setAsked] = useState("");
  const [to, setTo] = useState<"assistant" | "hr">(defaultTo);
  const toHr = to === "hr";
  const formRef = useRef<HTMLFormElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  return (
    <div className="space-y-3" lang={lang}>
      {pending && asked && (
        <div className="space-y-2" aria-live="polite">
          <div className={`ml-auto max-w-[85%] whitespace-pre-wrap rounded-lg px-4 py-2 text-sm text-white ${toHr ? "bg-emerald-700" : "bg-sky-700"}`}>{asked}</div>
          <p className="flex items-center gap-2 text-sm text-zinc-500">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-sky-600" />
            {toHr ? text.sending : text.thinking}
          </p>
        </div>
      )}

      {showSuggestions && !pending && !toHr && (
        <div className="space-y-2">
          <p className="text-sm text-zinc-600">{text.suggestionsTitle}</p>
          <div className="flex flex-wrap gap-2">
            {text.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  if (boxRef.current) {
                    boxRef.current.value = s;
                    boxRef.current.focus();
                  }
                }}
                className="rounded-full border border-zinc-300 bg-white px-3 py-1 text-sm text-zinc-700 hover:border-sky-400 hover:bg-sky-50"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm" role="radiogroup" aria-label={text.sendTo}>
        <span className="text-zinc-600">{text.sendTo}:</span>
        {(["assistant", "hr"] as const).map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={to === r}
            onClick={() => setTo(r)}
            disabled={pending}
            data-testid={`send-to-${r}`}
            className={`rounded-full border px-3 py-1 ${
              to === r
                ? r === "hr"
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-sky-700 bg-sky-700 text-white"
                : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            {r === "hr" ? text.toHr : text.toAssistant}
          </button>
        ))}
        {toHr && <span className="basis-full text-xs text-emerald-800">{text.hrNote}</span>}
      </div>

      <form
        ref={formRef}
        key={state.sent ?? 0}
        action={formAction}
        onSubmit={(e) => setAsked(String(new FormData(e.currentTarget).get("question") ?? "").trim())}
        className={`flex items-end gap-2 rounded-lg border bg-white p-2 focus-within:ring-1 ${
          toHr ? "border-emerald-400 focus-within:border-emerald-600 focus-within:ring-emerald-600" : "border-zinc-300 focus-within:border-sky-600 focus-within:ring-sky-600"
        }`}
      >
        <input type="hidden" name="to" value={to} />
        <textarea
          ref={boxRef}
          name="question"
          rows={2}
          maxLength={maxLength}
          required
          disabled={pending}
          defaultValue={state.error ? state.question : ""}
          placeholder={toHr ? text.placeholderHr : text.placeholder}
          aria-label={toHr ? text.placeholderHr : text.placeholder}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter makes a new line. Not while composing Japanese (IME).
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
          className="block max-h-48 min-h-[2.5rem] w-full resize-y border-0 bg-transparent px-2 py-1 text-sm focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={pending}
          className={`shrink-0 rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${toHr ? "bg-emerald-700 hover:bg-emerald-800" : "bg-sky-700 hover:bg-sky-800"}`}
        >
          {text.send}
        </button>
      </form>
      <p className="text-xs text-zinc-500">{text.disclaimer}</p>
    </div>
  );
}
