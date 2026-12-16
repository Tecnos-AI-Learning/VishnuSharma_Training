import type { FieldErrors } from "@/lib/validation/employee";

/** State returned by the employee form's server actions (see useActionState). */
export interface EmployeeFormState {
  status: "idle" | "error" | "saved";
  message?: string;
  fieldErrors?: FieldErrors;
  /** What the user typed, so the form keeps it after an error. */
  values?: Record<string, string>;
}

export const initialEmployeeFormState: EmployeeFormState = { status: "idle" };
