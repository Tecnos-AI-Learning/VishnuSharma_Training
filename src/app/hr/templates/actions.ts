"use server";
// Server actions for checklist templates. Each starts with requireHr() (enforced by
// tests/lib/hr-actions-guard.test.ts) because any POST request can reach them.
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { createTemplate, moveTemplate, setTemplateActive, UnknownArticleError, updateTemplate } from "@/lib/templates";
import { parseTemplateForm, templateFormValues } from "@/lib/validation/template";
import type { TemplateFormState } from "./form-state";

const Id = z.string().min(1).max(64);

export async function createTemplateAction(_prev: TemplateFormState, formData: FormData): Promise<TemplateFormState> {
  await requireHr();
  const parsed = parseTemplateForm(formData);
  const values = templateFormValues(formData);
  if (!parsed.success) return { status: "error", message: "Please fix the highlighted fields.", fieldErrors: parsed.fieldErrors, values };
  try {
    await createTemplate(getDb(), parsed.data);
  } catch (err) {
    if (err instanceof UnknownArticleError) return { status: "error", message: err.message, fieldErrors: { articleId: [err.message] }, values };
    throw err;
  }
  redirect("/hr/templates?saved=created");
}

export async function updateTemplateAction(id: string, _prev: TemplateFormState, formData: FormData): Promise<TemplateFormState> {
  await requireHr();
  const templateId = Id.parse(id);
  const parsed = parseTemplateForm(formData);
  const values = templateFormValues(formData);
  if (!parsed.success) return { status: "error", message: "Please fix the highlighted fields.", fieldErrors: parsed.fieldErrors, values };
  try {
    await updateTemplate(getDb(), templateId, parsed.data);
  } catch (err) {
    if (err instanceof UnknownArticleError) return { status: "error", message: err.message, fieldErrors: { articleId: [err.message] }, values };
    throw err;
  }
  redirect("/hr/templates?saved=updated");
}

export async function moveTemplateAction(id: string, direction: string): Promise<void> {
  await requireHr();
  await moveTemplate(getDb(), Id.parse(id), z.enum(["up", "down"]).parse(direction));
  refresh();
}

export async function setTemplateActiveAction(id: string, active: boolean): Promise<void> {
  await requireHr();
  await setTemplateActive(getDb(), Id.parse(id), z.boolean().parse(active));
  refresh();
}
