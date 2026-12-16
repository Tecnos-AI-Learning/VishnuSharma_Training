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
}

export function ChatComposer({
  action,
  text,
  maxLength,
  showSuggestions,
  lang,
}: {
  action: Action;
  text: ComposerText;
  maxLength: number;
  showSuggestions: boolean;
  lang: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [asked, setAsked] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  return (
    <div className="space-y-3" lang={lang}>
      {pending && asked && (
        <div className="space-y-2" aria-live="polite">
          <div className="ml-auto max-w-[85%] rounded-lg bg-sky-700 px-4 py-2 text-sm text-white whitespace-pre-wrap">{asked}</div>
          <p className="flex items-center gap-2 text-sm text-zinc-500">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-sky-600" />
            {text.thinking}
          </p>
        </div>
      )}

      {showSuggestions && !pending && (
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

      <form
        ref={formRef}
        key={state.sent ?? 0}
        action={formAction}
        onSubmit={(e) => setAsked(String(new FormData(e.currentTarget).get("question") ?? "").trim())}
        className="flex items-end gap-2 rounded-lg border border-zinc-300 bg-white p-2 focus-within:border-sky-600 focus-within:ring-1 focus-within:ring-sky-600"
      >
        <textarea
          ref={boxRef}
          name="question"
          rows={2}
          maxLength={maxLength}
          required
          disabled={pending}
          defaultValue={state.error ? state.question : ""}
          placeholder={text.placeholder}
          aria-label={text.placeholder}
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
          className="shrink-0 rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
        >
          {text.send}
        </button>
      </form>
      <p className="text-xs text-zinc-500">{text.disclaimer}</p>
    </div>
  );
}
