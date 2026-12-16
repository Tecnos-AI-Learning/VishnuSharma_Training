"use client";
// HR team page: add a colleague (name + email). They then get a one-time sign-in link.
import { useActionState } from "react";
import type { AddHrState } from "@/app/hr/team/actions";

const input =
  "mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600";

export function AddHrForm({ action }: { action: (prev: AddHrState, formData: FormData) => Promise<AddHrState> }) {
  const [state, formAction, pending] = useActionState(action, {} as AddHrState);
  return (
    // Keyed on the last added name so the fields clear after a success.
    <form key={state.added ?? "form"} action={formAction} className="space-y-3" data-testid="add-hr-form">
      {state.message && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.message}
        </p>
      )}
      {state.added && (
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {state.added} was added. Create a sign-in link for them below and send it to them.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-zinc-800">
          Name
          <input name="name" required maxLength={100} defaultValue={state.values?.name} className={input} />
        </label>
        <label className="block text-sm font-medium text-zinc-800">
          Work email
          <input name="email" type="email" required maxLength={254} defaultValue={state.values?.email} className={input} />
        </label>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Adding…" : "Add to HR team"}
      </button>
    </form>
  );
}
