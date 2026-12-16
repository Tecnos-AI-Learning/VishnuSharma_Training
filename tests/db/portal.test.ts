import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { changeTaskStatus, NotFoundError } from "@/lib/employees";
import { changeOwnTaskStatus, getMyChecklist, listGuides, pick, setMyLanguage, TaskLockedError } from "@/lib/portal";
import { portalText } from "@/lib/portal-text";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
let ana: { id: string; userId: string };
let minh: { id: string; userId: string };

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  const a = await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" } });
  const m = await db.employee.findUniqueOrThrow({ where: { email: "minh.tran@example.com" } });
  ana = { id: a.id, userId: a.userId! };
  minh = { id: m.id, userId: m.userId! };
}, 120_000);
afterAll(async () => testDb?.cleanup());

const firstTask = async (employeeId: string, status = "TODO" as const) =>
  db.task.findFirstOrThrow({ where: { employeeId, status }, orderBy: { dueDate: "asc" } });

describe("own checklist", () => {
  it("returns only the hire's own tasks, in date order, with guide links", async () => {
    const mine = await getMyChecklist(db, ana.id);
    expect(mine?.tasks.length).toBe(await db.task.count({ where: { employeeId: ana.id } }));
    expect(mine?.tasks.every((t) => t.employeeId === ana.id)).toBe(true);
    const dates = mine!.tasks.map((t) => t.dueDate.getTime());
    expect(dates).toEqual([...dates].sort((a, b) => a - b));
    expect(mine?.tasks.some((t) => t.article?.slug === "resident-registration")).toBe(true);
  });

  it("lets the hire start, finish and reopen their own task", async () => {
    const task = await firstTask(ana.id);
    expect((await changeOwnTaskStatus(db, ana.id, task.id, "IN_PROGRESS")).status).toBe("IN_PROGRESS");
    const done = await changeOwnTaskStatus(db, ana.id, task.id, "DONE");
    expect(done.completedAt).not.toBeNull();
    expect((await changeOwnTaskStatus(db, ana.id, task.id, "TODO")).completedAt).toBeNull();
  });

  it("treats another hire's task as not found", async () => {
    const theirs = await firstTask(minh.id);
    await expect(changeOwnTaskStatus(db, ana.id, theirs.id, "DONE")).rejects.toBeInstanceOf(NotFoundError);
    expect((await db.task.findUniqueOrThrow({ where: { id: theirs.id } })).status).toBe("TODO");
  });

  it("doesn't let the hire skip tasks or undo HR's skip", async () => {
    const task = await firstTask(ana.id);
    // @ts-expect-error SKIPPED is not an employee status: the type system blocks it, and so does the runtime check.
    await expect(changeOwnTaskStatus(db, ana.id, task.id, "SKIPPED")).rejects.toBeInstanceOf(TaskLockedError);
    await changeTaskStatus(db, task.id, "SKIPPED");
    await expect(changeOwnTaskStatus(db, ana.id, task.id, "TODO")).rejects.toBeInstanceOf(TaskLockedError);
  });

  it("rejects a change to the same status", async () => {
    const task = await firstTask(ana.id);
    await expect(changeOwnTaskStatus(db, ana.id, task.id, "TODO")).rejects.toThrow(/already/);
  });
});

describe("language", () => {
  it("updates both the login and the hire record", async () => {
    await setMyLanguage(db, minh.userId, minh.id, "en");
    const e = await db.employee.findUniqueOrThrow({ where: { id: minh.id }, include: { user: true } });
    expect(e.preferredLanguage).toBe("en");
    expect(e.user?.locale).toBe("en");
  });

  it("picks the right language version of bilingual fields", () => {
    const row = { titleEn: "Bank", titleJa: "銀行" };
    expect(pick(row, "title", "en")).toBe("Bank");
    expect(pick(row, "title", "ja")).toBe("銀行");
    expect(pick(row, "missing", "en")).toBe("");
  });

  it("has every interface string in both languages", () => {
    const en = portalText("en");
    const ja = portalText("ja");
    expect(Object.keys(ja).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(ja.status).sort()).toEqual(Object.keys(en.status).sort());
    expect(ja.progress(2, 10)).toContain("10");
  });
});

describe("guides", () => {
  it("lists all guides in three groups", async () => {
    const groups = await listGuides(db);
    expect(groups.map((g) => g.category)).toEqual(["ADMIN_PROCEDURE", "WORKPLACE_CULTURE", "DAILY_LIFE"]);
    expect(groups.flatMap((g) => g.guides)).toHaveLength(18);
  });
});
