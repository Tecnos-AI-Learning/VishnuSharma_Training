"use client";
// Create / edit form for a hire. Errors come back from the server action via useActionState.
import { useActionState } from "react";
import type { EmployeeFormState } from "@/app/hr/employees/form-state";
import { initialEmployeeFormState } from "@/app/hr/employees/form-state";

type Action = (prev: EmployeeFormState, formData: FormData) => Promise<EmployeeFormState>;

export interface EmployeeFormDefaults {
  fullName?: string;
  email?: string;
  nationality?: string;
  department?: string;
  startDate?: string;
  moveInDate?: string;
  visaType?: string;
  prefecture?: string;
  municipality?: string;
  hasDependents?: boolean;
  preferredLanguage?: "en" | "ja";
  hrContactId?: string;
}
type FieldName = keyof EmployeeFormDefaults;

const inputClass =
  "mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600 aria-[invalid=true]:border-red-500";

function Field({
  name,
  label,
  value,
  error,
  type = "text",
  required = true,
  hint,
}: {
  name: FieldName;
  label: string;
  value: string;
  error?: string;
  type?: string;
  required?: boolean;
  hint?: string;
}) {
  return (
    <label className="block text-sm font-medium text-zinc-800">
      {label}
      {!required && <span className="font-normal text-zinc-500"> (optional)</span>}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        className={inputClass}
      />
      {hint && !error && <span className="mt-1 block text-xs font-normal text-zinc-500">{hint}</span>}
      {error && (
        <span id={`${name}-error`} className="mt-1 block text-xs font-normal text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}

export function EmployeeForm({
  action,
  defaults = {},
  submitLabel,
  hrPeople,
}: {
  action: Action;
  defaults?: EmployeeFormDefaults;
  submitLabel: string;
  /** HR team members to choose the hire's HR contact from. */
  hrPeople: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, initialEmployeeFormState);
  const value = (name: FieldName) => state.values?.[name] ?? String(defaults[name] ?? "");
  const error = (name: FieldName) => state.fieldErrors?.[name as keyof NonNullable<EmployeeFormState["fieldErrors"]>]?.[0];
  const field = (name: FieldName, label: string, extra: { type?: string; required?: boolean; hint?: string } = {}) => (
    <Field name={name} label={label} value={value(name)} error={error(name)} {...extra} />
  );
  const dependents = state.values ? state.values.hasDependents === "on" : Boolean(defaults.hasDependents);
  // Remount the fields whenever the server returns values, so they show what was submitted.
  const fieldsKey = state.values ? JSON.stringify(state.values) : "defaults";

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`rounded-md px-3 py-2 text-sm ${state.status === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}
        >
          {state.message}
        </p>
      )}

      <div key={fieldsKey} className="space-y-6">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">Person</legend>
          {field("fullName", "Full name")}
          {field("email", "Email", { type: "email" })}
          {field("nationality", "Nationality")}
          {field("department", "Department", { required: false })}
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">Dates</legend>
          {field("startDate", "Start date", { type: "date" })}
          {field("moveInDate", "Move-in date", {
            type: "date",
            required: false,
            hint: "Resident registration is due 14 days after this. If blank, the start date is used.",
          })}
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">Residence in Japan</legend>
          {field("visaType", "Visa / residence status", { hint: "e.g. Engineer/Specialist in Humanities/International Services" })}
          {field("prefecture", "Prefecture")}
          {field("municipality", "City / ward", { hint: "e.g. Shinjuku-ku" })}
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">HR contact</legend>
          <label className="block text-sm font-medium text-zinc-800">
            HR contact
            <select
              name="hrContactId"
              required
              defaultValue={value("hrContactId")}
              aria-invalid={Boolean(error("hrContactId"))}
              className={inputClass}
            >
              <option value="" disabled>
                Choose…
              </option>
              {hrPeople.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {error("hrContactId") ? (
              <span className="mt-1 block text-xs text-red-600">{error("hrContactId")}</span>
            ) : (
              <span className="mt-1 block text-xs font-normal text-zinc-500">
                Looks after this hire from their first day. Their questions for HR go to this person unless they choose
                someone else.
              </span>
            )}
          </label>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">Preferences</legend>
          <label className="block text-sm font-medium text-zinc-800">
            Preferred language
            <select name="preferredLanguage" defaultValue={value("preferredLanguage") || "en"} className={inputClass}>
              <option value="en">English</option>
              <option value="ja">日本語 (Japanese)</option>
            </select>
            {error("preferredLanguage") && <span className="mt-1 block text-xs text-red-600">{error("preferredLanguage")}</span>}
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium text-zinc-800">
            <input type="checkbox" name="hasDependents" defaultChecked={dependents} className="h-4 w-4 rounded border-zinc-300" />
            Bringing dependent family members
          </label>
        </fieldset>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
