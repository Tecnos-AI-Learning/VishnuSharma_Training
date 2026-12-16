"use client";
// HR's reply to a question the assistant passed on. The reply appears in the hire's chat.
import { useActionState } from "react";
import type { ReplyFormState } from "@/app/hr/inbox/actions";

type Action = (prev: ReplyFormState, formData: FormData) => Promise<ReplyFormState>;

export function ReplyForm({ action, maxLength, hireName, open }: { action: Action; maxLength: number; hireName: string; open: boolean }) {
  const [state, formAction, pending] = useActionState(action, { status: "idle" } as ReplyFormState);
  return (
    <form action={formAction} className="space-y-3" data-testid="reply-form">
      {state.message && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.message}
        </p>
      )}
      <label className="block text-sm font-medium text-zinc-800">
        Your reply to {hireName}
        <textarea
          key={state.text ?? "empty"}
          name="reply"
          rows={5}
          maxLength={maxLength}
          defaultValue={state.text ?? ""}
          className="mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600"
        />
        <span className="mt-1 block text-xs font-normal text-zinc-500">
          It appears in their chat, marked as a reply from HR with your name. Write in the language they asked in.
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        {open && (
          <button
            type="submit"
            name="intent"
            value="close"
            disabled={pending}
            className="rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
          >
            {pending ? "Sending…" : "Send and close"}
          </button>
        )}
        <button
          type="submit"
          name="intent"
          value="send"
          disabled={pending}
          className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-60"
        >
          {open ? "Send and keep open" : "Send"}
        </button>
      </div>
    </form>
  );
}
