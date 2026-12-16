"use server";
// Employee-portal actions. Each starts with requireEmployee() (enforced by tests/lib/access-guard.test.ts)
// and only ever touches the signed-in hire's own records.
import { refresh } from "next/cache";
import { z } from "zod";
import { requireEmployee } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { changeOwnTaskStatus, EMPLOYEE_TASK_STATUSES, setMyLanguage } from "@/lib/portal";

export async function changeMyTaskAction(taskId: string, next: string): Promise<void> {
  const me = await requireEmployee();
  await changeOwnTaskStatus(getDb(), me.employeeId, z.string().min(1).max(64).parse(taskId), z.enum(EMPLOYEE_TASK_STATUSES).parse(next));
  refresh();
}

export async function setMyLanguageAction(locale: string): Promise<void> {
  const me = await requireEmployee();
  await setMyLanguage(getDb(), me.id, me.employeeId, z.enum(["en", "ja"]).parse(locale));
  refresh();
}
