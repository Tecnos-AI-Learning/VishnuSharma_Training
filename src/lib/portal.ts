// Data for the employee portal (/me). Every function is scoped to the signed-in hire's own employeeId,
// which callers take from requireEmployee(), never from the request.
import type { PrismaClient } from "@/generated/prisma/client";
import type { ArticleCategory, TaskStatus } from "@/generated/prisma/enums";
import { applyStatusChange } from "@/lib/checklist";
import { NotFoundError } from "@/lib/employees";

export type Locale = "en" | "ja";

export class TaskLockedError extends Error {
  constructor() {
    super("HR marked this task as not needed. Ask HR if you think you need it.");
    this.name = "TaskLockedError";
  }
}

/** Statuses a hire may set on their own tasks. Skipping is HR's decision. */
export const EMPLOYEE_TASK_STATUSES = ["TODO", "IN_PROGRESS", "DONE"] as const satisfies readonly TaskStatus[];
export type EmployeeTaskStatus = (typeof EMPLOYEE_TASK_STATUSES)[number];

/** Picks the English or Japanese version of a bilingual record's field. */
export function pick<T extends Record<string, unknown>>(row: T, field: string, locale: Locale): string {
  const value = row[`${field}${locale === "ja" ? "Ja" : "En"}`];
  return typeof value === "string" ? value : "";
}

export async function getMyChecklist(db: PrismaClient, employeeId: string) {
  return db.employee.findUnique({
    where: { id: employeeId },
    select: {
      fullName: true,
      startDate: true,
      moveInDate: true,
      municipality: true,
      prefecture: true,
      tasks: {
        orderBy: [{ dueDate: "asc" }, { sortOrder: "asc" }],
        include: { article: { select: { slug: true, titleEn: true, titleJa: true } } },
      },
    },
  });
}

export async function changeOwnTaskStatus(
  db: PrismaClient,
  employeeId: string,
  taskId: string,
  next: EmployeeTaskStatus,
  now = new Date(),
) {
  const task = await db.task.findUnique({ where: { id: taskId } });
  // Someone else's task looks exactly like a missing one.
  if (!task || task.employeeId !== employeeId) throw new NotFoundError("Task");
  if (task.status === "SKIPPED") throw new TaskLockedError();
  if (!(EMPLOYEE_TASK_STATUSES as readonly string[]).includes(next)) throw new TaskLockedError();
  const change = applyStatusChange(task.status, next, now);
  return db.task.update({ where: { id: taskId }, data: change });
}

export const GUIDE_CATEGORY_ORDER: ArticleCategory[] = ["ADMIN_PROCEDURE", "WORKPLACE_CULTURE", "DAILY_LIFE"];
export const GUIDE_CATEGORY_LABEL: Record<ArticleCategory, Record<Locale, string>> = {
  ADMIN_PROCEDURE: { en: "Admin procedures", ja: "行政手続き" },
  WORKPLACE_CULTURE: { en: "Workplace culture", ja: "職場の文化" },
  DAILY_LIFE: { en: "Daily life", ja: "日常生活" },
};

export async function listGuides(db: PrismaClient) {
  const rows = await db.article.findMany({
    select: { slug: true, category: true, titleEn: true, titleJa: true, reviewed: true },
    orderBy: { sortOrder: "asc" },
  });
  return GUIDE_CATEGORY_ORDER.map((category) => ({ category, guides: rows.filter((r) => r.category === category) }));
}

export async function getGuide(db: PrismaClient, slug: string) {
  return db.article.findUnique({ where: { slug } });
}

/** Sets the hire's language for content and the assistant (both the login and the hire record). */
export async function setMyLanguage(db: PrismaClient, userId: string, employeeId: string, locale: Locale) {
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { locale } }),
    db.employee.update({ where: { id: employeeId }, data: { preferredLanguage: locale } }),
  ]);
}
