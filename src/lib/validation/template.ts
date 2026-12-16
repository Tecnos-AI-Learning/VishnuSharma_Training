// Validation for the HR checklist template form. Works on FormData (strings) and returns typed input.
import { z } from "zod";

export const MIN_OFFSET_DAYS = -60;
export const MAX_OFFSET_DAYS = 365;

const requiredText = (label: string, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .optional()
    .transform((v) => v ?? "");

export const TemplateFormSchema = z.object({
  titleEn: requiredText("English title", 120),
  titleJa: requiredText("Japanese title", 120),
  descriptionEn: optionalText("English description", 2000),
  descriptionJa: optionalText("Japanese description", 2000),
  category: z.enum(["ADMIN", "LIFE", "COMPANY"], { error: "Choose a category" }),
  offsetDays: z
    .string({ error: "Days is required" })
    .trim()
    .regex(/^-?\d+$/, "Days must be a whole number")
    .transform(Number)
    .pipe(
      z
        .number()
        .min(MIN_OFFSET_DAYS, `Days must be between ${MIN_OFFSET_DAYS} and ${MAX_OFFSET_DAYS}`)
        .max(MAX_OFFSET_DAYS, `Days must be between ${MIN_OFFSET_DAYS} and ${MAX_OFFSET_DAYS}`),
    ),
  offsetFrom: z.enum(["START_DATE", "MOVE_IN_DATE"], { error: "Choose start date or move-in date" }),
  requiresDependents: z.boolean(),
  articleId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => (v ? v : null)),
  active: z.boolean(),
});

export type TemplateInput = z.output<typeof TemplateFormSchema>;
export type TemplateFieldErrors = Partial<Record<keyof TemplateInput, string[]>>;

export const TEMPLATE_TEXT_FIELDS = [
  "titleEn",
  "titleJa",
  "descriptionEn",
  "descriptionJa",
  "category",
  "offsetDays",
  "offsetFrom",
  "articleId",
] as const;
const CHECKBOXES = ["requiresDependents", "active"] as const;

const checked = (formData: FormData, name: string) => {
  const v = formData.get(name);
  return v === "on" || v === "true";
};

/** The raw values from a submitted form, so the form can be re-filled after an error. */
export function templateFormValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const name of TEMPLATE_TEXT_FIELDS) {
    const v = formData.get(name);
    values[name] = typeof v === "string" ? v : "";
  }
  for (const name of CHECKBOXES) values[name] = checked(formData, name) ? "on" : "";
  return values;
}

export function parseTemplateForm(
  formData: FormData,
): { success: true; data: TemplateInput } | { success: false; fieldErrors: TemplateFieldErrors } {
  const raw: Record<string, unknown> = {};
  for (const name of TEMPLATE_TEXT_FIELDS) {
    const v = formData.get(name);
    if (typeof v === "string") raw[name] = v;
  }
  for (const name of CHECKBOXES) raw[name] = checked(formData, name);
  const result = TemplateFormSchema.safeParse(raw);
  if (result.success) return { success: true, data: result.data };
  return { success: false, fieldErrors: z.flattenError(result.error).fieldErrors as TemplateFieldErrors };
}
