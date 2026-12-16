// Validation for the HR "new hire / edit hire" form. Works on FormData (strings) and returns typed input.
import { z } from "zod";
import { parseDateOnly } from "@/lib/dates";

const requiredText = (label: string, max = 120) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);

const dateOnly = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .refine((v) => {
      try {
        parseDateOnly(v);
        return true;
      } catch {
        return false;
      }
    }, `${label} must be a valid date (YYYY-MM-DD)`)
    .transform((v) => parseDateOnly(v));

export const EmployeeFormSchema = z.object({
  fullName: requiredText("Full name", 100),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  nationality: requiredText("Nationality", 60),
  department: z
    .string()
    .trim()
    .max(80, "Department must be 80 characters or fewer")
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  startDate: dateOnly("Start date"),
  moveInDate: z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      try {
        return parseDateOnly(v);
      } catch {
        ctx.addIssue({ code: "custom", message: "Move-in date must be a valid date (YYYY-MM-DD)" });
        return z.NEVER;
      }
    }),
  visaType: requiredText("Visa / residence status", 120),
  prefecture: requiredText("Prefecture", 40),
  municipality: requiredText("City / ward", 80),
  hasDependents: z.boolean(),
  preferredLanguage: z.enum(["en", "ja"], { error: "Choose English or Japanese" }),
  /** The HR user who looks after the hire (checked to be an HR user when saving). */
  hrContactId: z.string({ error: "Choose the hire's HR contact" }).trim().min(1, "Choose the hire's HR contact").max(64),
});

export type EmployeeInput = z.output<typeof EmployeeFormSchema>;
export type FieldErrors = Partial<Record<keyof EmployeeInput, string[]>>;

/** Field names used by the form, in display order. */
export const EMPLOYEE_FIELDS = [
  "fullName",
  "email",
  "nationality",
  "department",
  "startDate",
  "moveInDate",
  "visaType",
  "prefecture",
  "municipality",
  "hasDependents",
  "preferredLanguage",
  "hrContactId",
] as const;

/** The raw strings from a submitted form, so the form can be re-filled after an error. */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const name of EMPLOYEE_FIELDS) {
    const v = formData.get(name);
    values[name] = typeof v === "string" ? v : "";
  }
  return values;
}

export function parseEmployeeForm(
  formData: FormData,
): { success: true; data: EmployeeInput } | { success: false; fieldErrors: FieldErrors } {
  const raw = {
    ...formValues(formData),
    hasDependents: formData.get("hasDependents") === "on" || formData.get("hasDependents") === "true",
  };
  const result = EmployeeFormSchema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return { success: false, fieldErrors: z.flattenError(result.error).fieldErrors as FieldErrors };
}
