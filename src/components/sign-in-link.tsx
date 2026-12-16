"use client";
// HR panel on a hire's page: create a one-time sign-in link and copy it to send to the hire.
import { useActionState, useState } from "react";
import type { SignInLinkState } from "@/app/hr/employees/actions";

type Action = (prev: SignInLinkState) => Promise<SignInLinkState>;

export function SignInLinkPanel({
  action,
  hasPassword,
  pendingLinkExpiresAt,
  disabled,
}: {
  action: Action;
  hasPassword: boolean;
  pendingLinkExpiresAt: string | null;
  disabled: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [copied, setCopied] = useState(false);

  const status = hasPassword
    ? "Has set a password and can sign in."
    : pendingLinkExpiresAt
      ? `Hasn't set a password yet. A link was created and works until ${pendingLinkExpiresAt.slice(0, 10)}.`
      : "Hasn't set a password yet. Create a sign-in link and send it to them.";

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-700">{status}</p>
      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.link && (
        <div className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-sm text-emerald-900">
            Send this link to the hire. It works once, until {state.expiresAt?.slice(0, 10)}. It won&apos;t be shown
            again; earlier links no longer work.
          </p>
          <div className="flex gap-2">
            <input
              readOnly
              value={state.link}
              aria-label="Sign-in link"
              data-testid="sign-in-link"
              onFocus={(e) => e.currentTarget.select()}
              className="block w-full rounded-md border border-emerald-300 bg-white px-3 py-1.5 font-mono text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(state.link!);
                setCopied(true);
              }}
              className="rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-sm hover:bg-emerald-100"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
      <form action={formAction}>
        <button
          type="submit"
          disabled={pending || disabled}
          className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm hover:bg-zinc-50 disabled:opacity-50"
        >
          {hasPassword ? "Create password-reset link" : "Create sign-in link"}
        </button>
      </form>
    </div>
  );
}
