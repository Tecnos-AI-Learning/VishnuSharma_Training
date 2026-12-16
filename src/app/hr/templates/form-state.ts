import type { TemplateFieldErrors } from "@/lib/validation/template";

/** State returned by the template form's server actions (see useActionState). */
export interface TemplateFormState {
  status: "idle" | "error";
  message?: string;
  fieldErrors?: TemplateFieldErrors;
  /** What the user typed, so the form keeps it after an error. */
  values?: Record<string, string>;
}

export const initialTemplateFormState: TemplateFormState = { status: "idle" };
