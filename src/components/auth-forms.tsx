"use client";
import { useActionState } from "react";
import type { AuthFormState } from "@/app/(auth)/actions";

type Action = (prev: AuthFormState, formData: FormData) => Promise<AuthFormState>;

const inputClass =
  "mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600";
const buttonClass =
  "w-full rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60";

function ErrorBox({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
      {error}
    </p>
  );
}

export function SignInForm({ action, next }: { action: Action; next?: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      <ErrorBox error={state.error} />
      {next && <input type="hidden" name="next" value={next} />}
      <label className="block text-sm font-medium text-zinc-800">
        Email
        <input name="email" type="email" autoComplete="username" required defaultValue={state.email} className={inputClass} />
      </label>
      <label className="block text-sm font-medium text-zinc-800">
        Password
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </label>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function SetPasswordForm({ action, email, minLength }: { action: Action; email: string; minLength: number }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      <ErrorBox error={state.error} />
      {/* Lets password managers save the new password under the right account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <label className="block text-sm font-medium text-zinc-800">
        New password
        <input name="password" type="password" autoComplete="new-password" required minLength={minLength} className={inputClass} />
        <span className="mt-1 block text-xs font-normal text-zinc-500">At least {minLength} characters.</span>
      </label>
      <label className="block text-sm font-medium text-zinc-800">
        Repeat the password
        <input name="confirm" type="password" autoComplete="new-password" required minLength={minLength} className={inputClass} />
      </label>
      <button type="submit" disabled={pending} className={buttonClass}>
        {pending ? "Saving…" : "Set password and sign in"}
      </button>
    </form>
  );
}
