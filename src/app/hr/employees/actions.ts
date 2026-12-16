"use server";
// Server actions for the HR employee tracker. They can be called by any POST request, so each one
// starts with requireHr() (tests/lib/hr-actions-guard.test.ts enforces this) and validates its input.
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { changeTaskStatus, createEmployee, DuplicateEmailError, setEmployeeStatus, updateEmployee } from "@/lib/employees";
import { formValues, parseEmployeeForm } from "@/lib/validation/employee";
import type { EmployeeFormState } from "./form-state";

const Id = z.string().min(1).max(64);
const EmployeeStatusSchema = z.enum(["ACTIVE", "ARCHIVED"]);
const TaskStatusSchema = z.enum(["TODO", "IN_PROGRESS", "DONE", "SKIPPED"]);

export async function createEmployeeAction(_prev: EmployeeFormState, formData: FormData): Promise<EmployeeFormState> {
  await requireHr();
  const parsed = parseEmployeeForm(formData);
  if (!parsed.success) {
    return { status: "error", message: "Please fix the highlighted fields.", fieldErrors: parsed.fieldErrors, values: formValues(formData) };
  }
  let employeeId: string;
  try {
    const { employee } = await createEmployee(getDb(), parsed.data);
    employeeId = employee.id;
  } catch (err) {
    if (err instanceof DuplicateEmailError) {
      return { status: "error", message: err.message, fieldErrors: { email: [err.message] }, values: formValues(formData) };
    }
    throw err;
  }
  redirect(`/hr/employees/${employeeId}?created=1`);
}

export async function updateEmployeeAction(id: string, _prev: EmployeeFormState, formData: FormData): Promise<EmployeeFormState> {
  await requireHr();
  const employeeId = Id.parse(id);
  const parsed = parseEmployeeForm(formData);
  if (!parsed.success) {
    return { status: "error", message: "Please fix the highlighted fields.", fieldErrors: parsed.fieldErrors, values: formValues(formData) };
  }
  try {
    const summary = await updateEmployee(getDb(), employeeId, parsed.data);
    const changes = [
      summary.added && `${summary.added} task${summary.added === 1 ? "" : "s"} added`,
      summary.removed && `${summary.removed} removed`,
      summary.rescheduled && `${summary.rescheduled} rescheduled`,
    ].filter(Boolean);
    refresh();
    return { status: "saved", message: `Saved.${changes.length ? ` Checklist: ${changes.join(", ")}.` : ""}`, values: formValues(formData) };
  } catch (err) {
    if (err instanceof DuplicateEmailError) {
      return { status: "error", message: err.message, fieldErrors: { email: [err.message] }, values: formValues(formData) };
    }
    throw err;
  }
}

export async function setEmployeeStatusAction(id: string, status: string): Promise<void> {
  await requireHr();
  await setEmployeeStatus(getDb(), Id.parse(id), EmployeeStatusSchema.parse(status));
  refresh();
}

export async function changeTaskStatusAction(taskId: string, next: string): Promise<void> {
  await requireHr();
  await changeTaskStatus(getDb(), Id.parse(taskId), TaskStatusSchema.parse(next));
  refresh();
}
