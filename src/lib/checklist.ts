// Turns checklist templates into a hire's personal tasks. Pure functions: no database access,
// so the rules are easy to test and reuse from the seed, server actions and API routes.
import type { OffsetBase, TaskCategory, TaskStatus } from "@/generated/prisma/enums";
import { addDays } from "./dates";

export interface TemplateInput {
  id: string;
  titleEn: string;
  titleJa: string;
  descriptionEn: string;
  descriptionJa: string;
  category: TaskCategory;
  offsetDays: number;
  offsetFrom: OffsetBase;
  requiresDependents: boolean;
  articleId: string | null;
  sortOrder: number;
  active: boolean;
}

export interface HireInput {
  startDate: Date;
  /** When unknown, deadlines counted from the move-in date fall back to the start date. */
  moveInDate: Date | null;
  hasDependents: boolean;
}

export interface TaskDraft {
  templateId: string;
  titleEn: string;
  titleJa: string;
  descriptionEn: string;
  descriptionJa: string;
  category: TaskCategory;
  dueDate: Date;
  articleId: string | null;
  sortOrder: number;
}

/** Whether a template belongs on this hire's checklist. */
export function templateApplies(template: TemplateInput, hire: HireInput): boolean {
  if (!template.active) return false;
  if (template.requiresDependents && !hire.hasDependents) return false;
  return true;
}

/** Due date = base date (start date, or move-in date) + the template's offset in days. */
export function dueDateFor(template: Pick<TemplateInput, "offsetDays" | "offsetFrom">, hire: HireInput): Date {
  const base = template.offsetFrom === "MOVE_IN_DATE" ? (hire.moveInDate ?? hire.startDate) : hire.startDate;
  return addDays(base, template.offsetDays);
}

/** Builds the task list for a new hire: one copied task per applicable template, ordered by sortOrder. */
export function buildTasks(hire: HireInput, templates: TemplateInput[]): TaskDraft[] {
  return templates
    .filter((t) => templateApplies(t, hire))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((t) => ({
      templateId: t.id,
      titleEn: t.titleEn,
      titleJa: t.titleJa,
      descriptionEn: t.descriptionEn,
      descriptionJa: t.descriptionJa,
      category: t.category,
      dueDate: dueDateFor(t, hire),
      articleId: t.articleId,
      sortOrder: t.sortOrder,
    }));
}

const FINISHED: TaskStatus[] = ["DONE", "SKIPPED"];

/** A task is overdue when it isn't finished and its due date is before today (due today is not overdue). */
export function isOverdue(task: { status: TaskStatus; dueDate: Date }, today: Date): boolean {
  return !FINISHED.includes(task.status) && task.dueDate.getTime() < today.getTime();
}

/** Percentage of tasks done, rounded down. Skipped tasks don't count either way; no tasks means 0. */
export function progressPercent(tasks: { status: TaskStatus }[]): number {
  const counted = tasks.filter((t) => t.status !== "SKIPPED");
  if (counted.length === 0) return 0;
  const done = counted.filter((t) => t.status === "DONE").length;
  return Math.floor((done / counted.length) * 100);
}

const ALLOWED_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  TODO: ["IN_PROGRESS", "DONE", "SKIPPED"],
  IN_PROGRESS: ["TODO", "DONE", "SKIPPED"],
  DONE: ["TODO", "IN_PROGRESS"],
  SKIPPED: ["TODO"],
};

/**
 * Validates a status change and returns the fields to write.
 * `completedAt` is set when a task becomes DONE and cleared when it is reopened.
 */
export function applyStatusChange(
  current: TaskStatus,
  next: TaskStatus,
  now: Date = new Date(),
): { status: TaskStatus; completedAt: Date | null } {
  if (current === next) throw new Error(`Task is already ${current}`);
  if (!ALLOWED_TRANSITIONS[current].includes(next)) {
    throw new Error(`Cannot change a task from ${current} to ${next}`);
  }
  return { status: next, completedAt: next === "DONE" ? now : null };
}
