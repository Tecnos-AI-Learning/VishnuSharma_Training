"use client";
// Create / edit form for a checklist template. Errors come back from the server action via useActionState.
import { useActionState } from "react";
import type { TemplateFormState } from "@/app/hr/templates/form-state";
import { initialTemplateFormState } from "@/app/hr/templates/form-state";

type Action = (prev: TemplateFormState, formData: FormData) => Promise<TemplateFormState>;

export interface TemplateFormDefaults {
  titleEn?: string;
  titleJa?: string;
  descriptionEn?: string;
  descriptionJa?: string;
  category?: string;
  offsetDays?: number;
  offsetFrom?: string;
  articleId?: string;
  requiresDependents?: boolean;
  active?: boolean;
}
type FieldName = keyof TemplateFormDefaults;

export interface ArticleOption {
  id: string;
  titleEn: string;
  category: string;
}

const inputClass =
  "mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600 aria-[invalid=true]:border-red-500";
const ARTICLE_GROUP: Record<string, string> = {
  ADMIN_PROCEDURE: "Admin procedures",
  WORKPLACE_CULTURE: "Workplace culture",
  DAILY_LIFE: "Daily life",
};

function ErrorText({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <span id={id} className="mt-1 block text-xs font-normal text-red-600">
      {error}
    </span>
  );
}

export function TemplateForm({
  action,
  articles,
  defaults = {},
  submitLabel,
}: {
  action: Action;
  articles: ArticleOption[];
  defaults?: TemplateFormDefaults;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialTemplateFormState);
  const value = (name: FieldName) => state.values?.[name] ?? String(defaults[name] ?? "");
  const isChecked = (name: "requiresDependents" | "active", fallback: boolean) =>
    state.values ? state.values[name] === "on" : (defaults[name] ?? fallback);
  const error = (name: FieldName) => state.fieldErrors?.[name]?.[0];
  const fieldsKey = state.values ? JSON.stringify(state.values) : "defaults";

  const text = (name: FieldName, label: string, opts: { required?: boolean; multiline?: boolean; lang?: string } = {}) => {
    const err = error(name);
    const common = {
      name,
      defaultValue: value(name),
      lang: opts.lang,
      "aria-invalid": Boolean(err),
      "aria-describedby": err ? `${name}-error` : undefined,
      className: inputClass,
    };
    return (
      <label className="block text-sm font-medium text-zinc-800">
        {label}
        {opts.required === false && <span className="font-normal text-zinc-500"> (optional)</span>}
        {opts.multiline ? <textarea rows={3} {...common} /> : <input type="text" required={opts.required !== false} {...common} />}
        <ErrorText id={`${name}-error`} error={err} />
      </label>
    );
  };

  const groups = Object.entries(ARTICLE_GROUP).map(([cat, label]) => ({
    label,
    items: articles.filter((a) => a.category === cat),
  }));

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {state.message && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.message}
        </p>
      )}

      <div key={fieldsKey} className="space-y-6">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">Task text (shown to the hire in their language)</legend>
          {text("titleEn", "Title (English)")}
          {text("titleJa", "Title (Japanese)", { lang: "ja" })}
          {text("descriptionEn", "Description (English)", { required: false, multiline: true })}
          {text("descriptionJa", "Description (Japanese)", { required: false, multiline: true, lang: "ja" })}
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-3">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">Deadline</legend>
          <label className="block text-sm font-medium text-zinc-800">
            Days
            <input
              type="number"
              name="offsetDays"
              step={1}
              defaultValue={value("offsetDays") || "0"}
              aria-invalid={Boolean(error("offsetDays"))}
              aria-describedby={error("offsetDays") ? "offsetDays-error" : "offsetDays-hint"}
              className={inputClass}
            />
            {error("offsetDays") ? (
              <ErrorText id="offsetDays-error" error={error("offsetDays")} />
            ) : (
              <span id="offsetDays-hint" className="mt-1 block text-xs font-normal text-zinc-500">
                0 = on the day; negative = before it
              </span>
            )}
          </label>
          <label className="block text-sm font-medium text-zinc-800 sm:col-span-2">
            Counted from
            <select name="offsetFrom" defaultValue={value("offsetFrom") || "START_DATE"} className={inputClass}>
              <option value="START_DATE">The hire&apos;s start date</option>
              <option value="MOVE_IN_DATE">The hire&apos;s move-in date (start date if unknown)</option>
            </select>
            <ErrorText id="offsetFrom-error" error={error("offsetFrom")} />
          </label>
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">Grouping and guide</legend>
          <label className="block text-sm font-medium text-zinc-800">
            Category
            <select name="category" defaultValue={value("category") || "ADMIN"} className={inputClass}>
              <option value="ADMIN">Admin procedures</option>
              <option value="LIFE">Daily life</option>
              <option value="COMPANY">Company</option>
            </select>
            <ErrorText id="category-error" error={error("category")} />
          </label>
          <label className="block text-sm font-medium text-zinc-800">
            Linked guide <span className="font-normal text-zinc-500">(optional)</span>
            <select
              name="articleId"
              defaultValue={value("articleId")}
              aria-invalid={Boolean(error("articleId"))}
              className={inputClass}
            >
              <option value="">No guide</option>
              {groups.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.items.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.titleEn}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ErrorText id="articleId-error" error={error("articleId")} />
          </label>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold text-zinc-900">Who gets it</legend>
          <label className="flex items-center gap-2 text-sm text-zinc-800">
            <input
              type="checkbox"
              name="requiresDependents"
              defaultChecked={isChecked("requiresDependents", false)}
              className="h-4 w-4 rounded border-zinc-300"
            />
            Only hires bringing dependent family members
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-800">
            <input type="checkbox" name="active" defaultChecked={isChecked("active", true)} className="h-4 w-4 rounded border-zinc-300" />
            Active (inactive templates aren&apos;t given to new hires)
          </label>
        </fieldset>
      </div>

      <p className="text-xs text-zinc-500">
        Changes apply to new hires. Hires who already have this task keep its wording. If they haven&apos;t finished
        it, its deadline is recalculated with the new timing the next time you save that hire&apos;s details.
        Deactivating doesn&apos;t remove the task from hires who already have it.
      </p>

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
