// HR employee tracker: data operations. Plain functions taking a Prisma client, so they are tested
// against a throwaway database (tests/db/employees.test.ts). Access checks happen in the callers
// (server actions / route handlers) via requireHr().
import type { EmployeeStatus, TaskStatus } from "@/generated/prisma/enums";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { applyStatusChange, buildTasks, dueDateFor, isOverdue, progressPercent, templateApplies } from "@/lib/checklist";
import type { CsvValue } from "@/lib/csv";
import type { EmployeeInput } from "@/lib/validation/employee";

export class DuplicateEmailError extends Error {
  constructor(email: string) {
    super(`Someone with the email ${email} already exists.`);
    this.name = "DuplicateEmailError";
  }
}
export class NotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found.`);
    this.name = "NotFoundError";
  }
}
export class UnknownHrContactError extends Error {
  constructor() {
    super("Choose an HR team member as the hire's HR contact.");
    this.name = "UnknownHrContactError";
  }
}

async function assertHrContact(tx: Prisma.TransactionClient, hrContactId: string) {
  const user = await tx.user.findUnique({ where: { id: hrContactId }, select: { role: true } });
  if (user?.role !== "HR") throw new UnknownHrContactError();
}

// ───────────────────────────── Listing ─────────────────────────────

export type StatusFilter = "ACTIVE" | "ARCHIVED" | "ALL";

export interface EmployeeListFilters {
  status?: StatusFilter;
  overdueOnly?: boolean;
  /** Case-insensitive search over name, email, nationality, department and city/ward. */
  q?: string;
}

export interface EmployeeRow {
  id: string;
  fullName: string;
  email: string;
  nationality: string;
  department: string | null;
  startDate: Date;
  moveInDate: Date | null;
  visaType: string;
  prefecture: string;
  municipality: string;
  hasDependents: boolean;
  preferredLanguage: string;
  status: EmployeeStatus;
  progress: number;
  doneCount: number;
  totalCount: number;
  overdueCount: number;
  nextTask: { titleEn: string; dueDate: Date } | null;
}

/** Reads filters from URL search params, ignoring anything unexpected. */
export function parseListFilters(params: Record<string, string | string[] | undefined>): Required<EmployeeListFilters> {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const status = one(params.status).toUpperCase();
  return {
    status: status === "ARCHIVED" || status === "ALL" ? status : "ACTIVE",
    overdueOnly: one(params.overdue) === "1" || one(params.overdue) === "true",
    q: one(params.q).trim().slice(0, 100),
  };
}

export async function listEmployees(
  db: PrismaClient,
  filters: EmployeeListFilters,
  today: Date,
): Promise<EmployeeRow[]> {
  const status = filters.status ?? "ACTIVE";
  const employees = await db.employee.findMany({
    where: status === "ALL" ? {} : { status },
    include: { tasks: { select: { status: true, dueDate: true, titleEn: true, sortOrder: true } } },
    orderBy: [{ startDate: "desc" }, { fullName: "asc" }],
  });

  const q = filters.q?.trim().toLowerCase();
  const rows = employees
    .filter(
      (e) =>
        !q ||
        [e.fullName, e.email, e.nationality, e.department ?? "", e.municipality, e.prefecture].some((f) =>
          f.toLowerCase().includes(q),
        ),
    )
    .map((e): EmployeeRow => {
      const open = e.tasks
        .filter((t) => t.status === "TODO" || t.status === "IN_PROGRESS")
        .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime() || a.sortOrder - b.sortOrder);
      const { tasks } = e;
      return {
        id: e.id,
        fullName: e.fullName,
        email: e.email,
        nationality: e.nationality,
        department: e.department,
        startDate: e.startDate,
        moveInDate: e.moveInDate,
        visaType: e.visaType,
        prefecture: e.prefecture,
        municipality: e.municipality,
        hasDependents: e.hasDependents,
        preferredLanguage: e.preferredLanguage,
        status: e.status,
        progress: progressPercent(tasks),
        doneCount: tasks.filter((t) => t.status === "DONE").length,
        totalCount: tasks.filter((t) => t.status !== "SKIPPED").length,
        overdueCount: tasks.filter((t) => isOverdue(t, today)).length,
        nextTask: open[0] ? { titleEn: open[0].titleEn, dueDate: open[0].dueDate } : null,
      };
    });

  return filters.overdueOnly ? rows.filter((r) => r.overdueCount > 0) : rows;
}

// ───────────────────────────── Detail ─────────────────────────────

export async function getEmployeeDetail(db: PrismaClient, id: string) {
  return db.employee.findUnique({
    where: { id },
    include: {
      tasks: {
        orderBy: [{ dueDate: "asc" }, { sortOrder: "asc" }],
        include: { article: { select: { slug: true, titleEn: true } } },
      },
      hrContact: { select: { id: true, name: true } },
    },
  });
}
export type EmployeeDetail = NonNullable<Awaited<ReturnType<typeof getEmployeeDetail>>>;

// ───────────────────────────── Create / update ─────────────────────────────

async function assertEmailFree(tx: Prisma.TransactionClient, email: string, exceptEmployeeId?: string) {
  const employee = await tx.employee.findUnique({ where: { email } });
  if (employee && employee.id !== exceptEmployeeId) throw new DuplicateEmailError(email);
  // A login with this email blocks it too, unless it's the same hire's own login.
  const user = await tx.user.findUnique({ where: { email }, include: { employee: true } });
  if (user && (!exceptEmployeeId || user.employee?.id !== exceptEmployeeId)) throw new DuplicateEmailError(email);
}

/** Creates a hire, their EMPLOYEE login, and their checklist from the active templates. */
export async function createEmployee(db: PrismaClient, input: EmployeeInput) {
  return db.$transaction(async (tx) => {
    await assertEmailFree(tx, input.email);
    await assertHrContact(tx, input.hrContactId);
    const user = await tx.user.create({
      data: { email: input.email, name: input.fullName, role: "EMPLOYEE", locale: input.preferredLanguage },
    });
    const employee = await tx.employee.create({ data: { ...input, userId: user.id } });
    const templates = await tx.checklistTemplate.findMany({ where: { active: true } });
    const tasks = buildTasks(employee, templates);
    if (tasks.length) await tx.task.createMany({ data: tasks.map((t) => ({ ...t, employeeId: employee.id })) });
    return { employee, taskCount: tasks.length };
  });
}

export interface SyncSummary {
  added: number;
  removed: number;
  rescheduled: number;
}

/**
 * Updates a hire's details, then brings their checklist in line with the new details:
 * - adds tasks for templates that now apply (e.g. dependents were added);
 * - removes untouched (TODO) tasks whose template no longer applies; started, done or skipped ones stay;
 * - recalculates due dates of unfinished template tasks (e.g. the start or move-in date changed).
 */
export async function updateEmployee(db: PrismaClient, id: string, input: EmployeeInput): Promise<SyncSummary> {
  return db.$transaction(async (tx) => {
    const existing = await tx.employee.findUnique({ where: { id }, include: { tasks: true } });
    if (!existing) throw new NotFoundError("Employee");
    if (input.email !== existing.email) await assertEmailFree(tx, input.email, id);
    await assertHrContact(tx, input.hrContactId);

    const employee = await tx.employee.update({ where: { id }, data: input });
    if (existing.userId) {
      await tx.user.update({
        where: { id: existing.userId },
        data: { email: input.email, name: input.fullName, locale: input.preferredLanguage },
      });
    }

    const templates = await tx.checklistTemplate.findMany({ where: { active: true } });
    const byTemplate = new Map(existing.tasks.filter((t) => t.templateId).map((t) => [t.templateId!, t]));
    const summary: SyncSummary = { added: 0, removed: 0, rescheduled: 0 };

    // Add newly applicable tasks.
    const toAdd = buildTasks(employee, templates).filter((t) => !byTemplate.has(t.templateId));
    if (toAdd.length) {
      await tx.task.createMany({ data: toAdd.map((t) => ({ ...t, employeeId: id })) });
      summary.added = toAdd.length;
    }

    for (const template of templates) {
      const task = byTemplate.get(template.id);
      if (!task) continue;
      if (!templateApplies(template, employee)) {
        if (task.status === "TODO") {
          await tx.task.delete({ where: { id: task.id } });
          summary.removed++;
        }
        continue;
      }
      if (task.status === "DONE" || task.status === "SKIPPED") continue;
      const due = dueDateFor(template, employee);
      if (due.getTime() !== task.dueDate.getTime()) {
        await tx.task.update({ where: { id: task.id }, data: { dueDate: due } });
        summary.rescheduled++;
      }
    }
    return summary;
  });
}

export async function setEmployeeStatus(db: PrismaClient, id: string, status: EmployeeStatus) {
  const existing = await db.employee.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError("Employee");
  return db.employee.update({ where: { id }, data: { status } });
}

/** Changes a task's status using the checklist rules (sets/clears completedAt). */
export async function changeTaskStatus(db: PrismaClient, taskId: string, next: TaskStatus, now = new Date()) {
  const task = await db.task.findUnique({ where: { id: taskId } });
  if (!task) throw new NotFoundError("Task");
  return db.task.update({ where: { id: taskId }, data: applyStatusChange(task.status, next, now) });
}

// ───────────────────────────── CSV export ─────────────────────────────

export const CSV_HEADERS = [
  "Name",
  "Email",
  "Nationality",
  "Department",
  "Start date",
  "Move-in date",
  "Prefecture",
  "City / ward",
  "Visa / residence status",
  "Dependents",
  "Language",
  "Status",
  "Progress %",
  "Tasks done",
  "Tasks total",
  "Overdue tasks",
  "Next task",
  "Next task due",
];

export function employeeCsvRows(rows: EmployeeRow[]): CsvValue[][] {
  return rows.map((r) => [
    r.fullName,
    r.email,
    r.nationality,
    r.department,
    r.startDate,
    r.moveInDate,
    r.prefecture,
    r.municipality,
    r.visaType,
    r.hasDependents,
    r.preferredLanguage,
    r.status,
    r.progress,
    r.doneCount,
    r.totalCount,
    r.overdueCount,
    r.nextTask?.titleEn,
    r.nextTask?.dueDate,
  ]);
}
