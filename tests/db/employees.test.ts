import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  changeTaskStatus,
  createEmployee,
  CSV_HEADERS,
  DuplicateEmailError,
  employeeCsvRows,
  getEmployeeDetail,
  listEmployees,
  NotFoundError,
  parseListFilters,
  setEmployeeStatus,
  updateEmployee,
} from "@/lib/employees";
import { formatDateOnly, parseDateOnly } from "@/lib/dates";
import type { EmployeeInput } from "@/lib/validation/employee";
import { templates } from "../../prisma/seed-data/templates";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
/** The seeded demo HR user, every test hire's HR contact. */
let hrContactId: string;
const generalCount = templates.filter((t) => !t.requiresDependents).length;
const familyCount = templates.length;

function hire(overrides: Partial<EmployeeInput> = {}): EmployeeInput {
  return {
    fullName: "Priya Nair",
    email: "priya.nair@example.com",
    nationality: "India",
    department: "Finance",
    startDate: parseDateOnly("2027-03-01"),
    moveInDate: parseDateOnly("2027-02-20"),
    visaType: "Engineer/Specialist in Humanities/International Services",
    prefecture: "Kanagawa",
    municipality: "Yokohama-shi",
    hasDependents: false,
    preferredLanguage: "en",
    hrContactId,
    ...overrides,
  };
}

async function taskByKey(employeeId: string, key: string) {
  return db.task.findFirst({ where: { employeeId, template: { key } } });
}

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  hrContactId = (await db.user.findUniqueOrThrow({ where: { email: "hr@example.com" } })).id;
}, 120_000);
afterAll(async () => testDb?.cleanup());

describe("createEmployee", () => {
  it("creates the hire, an EMPLOYEE login, and their checklist", async () => {
    const { employee, taskCount } = await createEmployee(db, hire());
    expect(taskCount).toBe(generalCount);
    const user = await db.user.findUniqueOrThrow({ where: { id: employee.userId! } });
    expect(user).toMatchObject({ role: "EMPLOYEE", email: "priya.nair@example.com", locale: "en" });
    const detail = await getEmployeeDetail(db, employee.id);
    expect(detail?.tasks).toHaveLength(generalCount);
  });

  it("dates the checklist from the hire's start and move-in dates", async () => {
    const e = await db.employee.findUniqueOrThrow({ where: { email: "priya.nair@example.com" } });
    expect(formatDateOnly((await taskByKey(e.id, "resident-registration"))!.dueDate)).toBe("2027-03-06"); // 02-20 + 14
    expect(formatDateOnly((await taskByKey(e.id, "my-number"))!.dueDate)).toBe("2027-03-31"); // 03-01 + 30
  });

  it("adds the family tasks for a hire with dependents", async () => {
    const { taskCount } = await createEmployee(db, hire({ email: "family@example.com", hasDependents: true }));
    expect(taskCount).toBe(familyCount);
  });

  it("skips inactive templates", async () => {
    await db.checklistTemplate.update({ where: { key: "phone-number" }, data: { active: false } });
    const { employee, taskCount } = await createEmployee(db, hire({ email: "inactive-check@example.com" }));
    expect(taskCount).toBe(generalCount - 1);
    expect(await taskByKey(employee.id, "phone-number")).toBeNull();
    await db.checklistTemplate.update({ where: { key: "phone-number" }, data: { active: true } });
  });

  it("rejects an email that another hire already uses", async () => {
    await expect(createEmployee(db, hire())).rejects.toBeInstanceOf(DuplicateEmailError);
  });

  it("rejects an email that the HR login uses", async () => {
    await expect(createEmployee(db, hire({ email: "hr@example.com" }))).rejects.toBeInstanceOf(DuplicateEmailError);
  });

  it("creates nothing when it fails", async () => {
    const before = await Promise.all([db.user.count(), db.employee.count(), db.task.count()]);
    await createEmployee(db, hire()).catch(() => {});
    expect(await Promise.all([db.user.count(), db.employee.count(), db.task.count()])).toEqual(before);
  });
});

describe("updateEmployee", () => {
  async function fresh(email: string, overrides: Partial<EmployeeInput> = {}) {
    const input = hire({ email, ...overrides });
    const { employee } = await createEmployee(db, input);
    return { id: employee.id, input };
  }

  it("updates the hire and their login's name, email and language", async () => {
    const { id, input } = await fresh("rename@example.com");
    await updateEmployee(db, id, { ...input, fullName: "Priya N.", email: "renamed@example.com", preferredLanguage: "ja" });
    const e = await db.employee.findUniqueOrThrow({ where: { id }, include: { user: true } });
    expect(e.fullName).toBe("Priya N.");
    expect(e.user).toMatchObject({ name: "Priya N.", email: "renamed@example.com", locale: "ja" });
  });

  it("moves unfinished deadlines when the start date changes, but not finished ones", async () => {
    const { id, input } = await fresh("reschedule@example.com");
    const done = (await taskByKey(id, "it-account-setup"))!;
    await changeTaskStatus(db, done.id, "DONE");

    const summary = await updateEmployee(db, id, { ...input, startDate: parseDateOnly("2027-04-01") });
    expect(formatDateOnly((await taskByKey(id, "my-number"))!.dueDate)).toBe("2027-05-01");
    expect(formatDateOnly((await taskByKey(id, "it-account-setup"))!.dueDate)).toBe("2027-03-01"); // done: unchanged
    expect(summary.rescheduled).toBeGreaterThan(0);
    expect(summary.added).toBe(0);
  });

  it("moves resident registration when the move-in date changes", async () => {
    const { id, input } = await fresh("movein@example.com");
    await updateEmployee(db, id, { ...input, moveInDate: parseDateOnly("2027-03-10") });
    expect(formatDateOnly((await taskByKey(id, "resident-registration"))!.dueDate)).toBe("2027-03-24");
  });

  it("adds family tasks when dependents are added", async () => {
    const { id, input } = await fresh("adds-family@example.com");
    const summary = await updateEmployee(db, id, { ...input, hasDependents: true });
    expect(summary.added).toBe(familyCount - generalCount);
    expect(await db.task.count({ where: { employeeId: id } })).toBe(familyCount);
  });

  it("removes untouched family tasks when dependents are removed, but keeps started ones", async () => {
    const { id, input } = await fresh("drops-family@example.com", { hasDependents: true });
    const started = (await taskByKey(id, "dependents-insurance"))!;
    await changeTaskStatus(db, started.id, "IN_PROGRESS");

    const summary = await updateEmployee(db, id, { ...input, hasDependents: false });
    expect(summary.removed).toBe(1); // family-schooling (untouched)
    expect(await taskByKey(id, "family-schooling")).toBeNull();
    expect((await taskByKey(id, "dependents-insurance"))?.status).toBe("IN_PROGRESS");
  });

  it("changes nothing when nothing relevant changed", async () => {
    const { id, input } = await fresh("no-change@example.com");
    expect(await updateEmployee(db, id, { ...input, department: "Legal" })).toEqual({ added: 0, removed: 0, rescheduled: 0 });
  });

  it("rejects changing to an email someone else uses", async () => {
    const { id, input } = await fresh("dup-target@example.com");
    await expect(updateEmployee(db, id, { ...input, email: "ana.souza@example.com" })).rejects.toBeInstanceOf(DuplicateEmailError);
  });

  it("allows saving with the hire's own email unchanged", async () => {
    const { id, input } = await fresh("own-email@example.com");
    await expect(updateEmployee(db, id, input)).resolves.toBeDefined();
  });

  it("reports a missing hire", async () => {
    await expect(updateEmployee(db, "nope", hire())).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("tasks and archiving", () => {
  it("changes task status with the checklist rules", async () => {
    const task = (await db.task.findFirst({ where: { status: "TODO" } }))!;
    const now = new Date("2027-01-08T02:00:00Z");
    const done = await changeTaskStatus(db, task.id, "DONE", now);
    expect(done.completedAt?.toISOString()).toBe(now.toISOString());
    const reopened = await changeTaskStatus(db, task.id, "TODO");
    expect(reopened.completedAt).toBeNull();
    await expect(changeTaskStatus(db, task.id, "TODO")).rejects.toThrow(/already/);
    await expect(changeTaskStatus(db, "nope", "DONE")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("archives and restores a hire", async () => {
    const e = await db.employee.findUniqueOrThrow({ where: { email: "minh.tran@example.com" } });
    await setEmployeeStatus(db, e.id, "ARCHIVED");
    const today = parseDateOnly("2027-01-01");
    expect((await listEmployees(db, {}, today)).map((r) => r.email)).not.toContain("minh.tran@example.com");
    expect((await listEmployees(db, { status: "ARCHIVED" }, today)).map((r) => r.email)).toEqual(["minh.tran@example.com"]);
    await setEmployeeStatus(db, e.id, "ACTIVE");
    expect((await listEmployees(db, {}, today)).map((r) => r.email)).toContain("minh.tran@example.com");
  });
});

describe("listEmployees", () => {
  it("shows progress, task counts and the next open task", async () => {
    const ana = await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" }, include: { tasks: true } });
    const [first, second] = ana.tasks;
    await changeTaskStatus(db, first.id, "DONE");
    await changeTaskStatus(db, second.id, "SKIPPED");

    const row = (await listEmployees(db, { q: "ana.souza" }, parseDateOnly("2027-01-01")))[0];
    expect(row.totalCount).toBe(generalCount - 1); // skipped tasks don't count
    expect(row.doneCount).toBe(1);
    expect(row.progress).toBe(Math.floor((1 / (generalCount - 1)) * 100));
    expect(row.nextTask).not.toBeNull();
  });

  it("counts overdue tasks relative to today and can filter to hires with overdue tasks", async () => {
    const early = await listEmployees(db, { q: "ana.souza" }, parseDateOnly("2027-01-01"));
    expect(early[0].overdueCount).toBe(0);
    const late = await listEmployees(db, { q: "ana.souza" }, parseDateOnly("2027-06-01"));
    expect(late[0].overdueCount).toBe(late[0].totalCount - late[0].doneCount);

    const overdueEarly = await listEmployees(db, { overdueOnly: true }, parseDateOnly("2026-12-01"));
    expect(overdueEarly).toEqual([]);
    const overdueLate = await listEmployees(db, { overdueOnly: true }, parseDateOnly("2027-06-01"));
    expect(overdueLate.length).toBeGreaterThan(0);
    expect(overdueLate.every((r) => r.overdueCount > 0)).toBe(true);
  });

  it("searches name, email, nationality, department and city, ignoring case", async () => {
    const today = parseDateOnly("2027-01-01");
    for (const q of ["ANA SOUZA", "souza@", "brazil", "engineering", "shinjuku"]) {
      expect((await listEmployees(db, { q }, today)).map((r) => r.email), q).toContain("ana.souza@example.com");
    }
    expect(await listEmployees(db, { q: "zzz-no-match" }, today)).toEqual([]);
  });

  it("lists newest start dates first", async () => {
    const rows = await listEmployees(db, {}, parseDateOnly("2027-01-01"));
    const starts = rows.map((r) => r.startDate.getTime());
    expect(starts).toEqual([...starts].sort((a, b) => b - a));
  });
});

describe("parseListFilters", () => {
  it("defaults to active hires, no overdue filter, no search", () => {
    expect(parseListFilters({})).toEqual({ status: "ACTIVE", overdueOnly: false, q: "" });
  });

  it("reads status, overdue and search, ignoring junk", () => {
    expect(parseListFilters({ status: "archived", overdue: "1", q: "  ana  " })).toEqual({ status: "ARCHIVED", overdueOnly: true, q: "ana" });
    expect(parseListFilters({ status: "DROP TABLE", overdue: "yes" }).status).toBe("ACTIVE");
    expect(parseListFilters({ status: ["ALL", "ACTIVE"] }).status).toBe("ALL");
    expect(parseListFilters({ q: "x".repeat(500) }).q).toHaveLength(100);
  });
});

describe("CSV rows", () => {
  it("has one value per header", async () => {
    const rows = employeeCsvRows(await listEmployees(db, { status: "ALL" }, parseDateOnly("2027-01-01")));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r).toHaveLength(CSV_HEADERS.length);
  });
});
