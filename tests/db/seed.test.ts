// Runs the real migrations and seed against a throwaway SQLite file, then checks the result.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import { createPrismaClient } from "@/lib/db";
import { formatDateOnly } from "@/lib/dates";
import { seed } from "../../prisma/seed";
import { articles } from "../../prisma/seed-data/articles";
import { templates } from "../../prisma/seed-data/templates";
import { demoHires } from "../../prisma/seed-data/demo";

const root = path.resolve(import.meta.dirname, "../..");
const dbFile = `prisma/test-${process.pid}.db`;
const url = `file:./${dbFile}`;
let db: PrismaClient;

function removeDbFiles() {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(path.join(root, dbFile + suffix), { force: true });
}

beforeAll(async () => {
  removeDbFiles();
  execFileSync(process.execPath, [path.join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy"], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
  db = createPrismaClient(url);
  await seed(db);
}, 120_000);

afterAll(async () => {
  await db?.$disconnect();
  removeDbFiles();
});

describe("starter content", () => {
  it("loads every article and template", async () => {
    expect(await db.article.count()).toBe(articles.length);
    expect(await db.checklistTemplate.count()).toBe(templates.length);
  });

  it("covers the required admin procedures", async () => {
    const slugs = (await db.article.findMany({ where: { category: "ADMIN_PROCEDURE" } })).map((a) => a.slug);
    for (const s of [
      "resident-registration",
      "my-number",
      "health-insurance",
      "pension",
      "bank-account",
      "personal-seal",
      "phone-sim",
      "commuter-pass",
      "income-and-resident-tax",
    ]) {
      expect(slugs).toContain(s);
    }
  });

  it("covers workplace culture and daily life", async () => {
    const culture = await db.article.findMany({ where: { category: "WORKPLACE_CULTURE" } });
    const life = await db.article.findMany({ where: { category: "DAILY_LIFE" } });
    expect(culture.map((a) => a.slug)).toEqual(
      expect.arrayContaining(["horenso", "decision-making", "meetings-and-email", "business-etiquette"]),
    );
    expect(life.map((a) => a.slug)).toEqual(
      expect.arrayContaining(["garbage-separation", "housing", "transport", "emergencies", "healthcare"]),
    );
  });

  it("gives every procedure steps, what to bring and Japanese phrases (EN) and steps + documents (JA)", async () => {
    const procedures = await db.article.findMany({ where: { category: "ADMIN_PROCEDURE" } });
    for (const a of procedures) {
      for (const heading of ["## Steps", "## What to bring", "## Useful Japanese"]) {
        expect(a.bodyEn, `${a.slug} EN is missing "${heading}"`).toContain(heading);
      }
      for (const heading of ["## 手順", "## 必要なもの"]) {
        expect(a.bodyJa, `${a.slug} JA is missing "${heading}"`).toContain(heading);
      }
    }
  });

  it("has English and Japanese text for every article, with Japanese actually in Japanese", async () => {
    const japanese = /[぀-ヿ一-龯]/;
    for (const a of await db.article.findMany()) {
      expect(a.titleEn.trim(), a.slug).not.toBe("");
      expect(a.bodyEn.length, a.slug).toBeGreaterThan(200);
      expect(a.titleJa, a.slug).toMatch(japanese);
      expect(a.bodyJa, a.slug).toMatch(japanese);
    }
  });

  it("marks all starter articles as not yet reviewed by HR", async () => {
    expect(await db.article.count({ where: { reviewed: true } })).toBe(0);
  });

  it("links templates to existing articles", async () => {
    const linked = await db.checklistTemplate.findMany({ where: { articleId: { not: null } }, include: { article: true } });
    expect(linked.length).toBe(templates.filter((t) => t.articleSlug).length);
    for (const t of linked) expect(t.article?.slug).toBe(templates.find((s) => s.key === t.key)?.articleSlug);
  });

  it("has unique template keys and article slugs in the seed files", () => {
    expect(new Set(templates.map((t) => t.key)).size).toBe(templates.length);
    expect(new Set(articles.map((a) => a.slug)).size).toBe(articles.length);
  });
});

describe("demo hires and their checklists", () => {
  it("creates an HR user and one EMPLOYEE login per demo hire", async () => {
    expect(await db.user.count({ where: { role: "HR" } })).toBe(1);
    for (const h of demoHires) {
      const e = await db.employee.findUniqueOrThrow({ where: { email: h.email }, include: { user: true } });
      expect(e.user?.role).toBe("EMPLOYEE");
    }
  });

  it("gives a hire without dependents only the general tasks", async () => {
    const ana = await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" }, include: { tasks: true } });
    const general = templates.filter((t) => !t.requiresDependents).length;
    expect(ana.tasks).toHaveLength(general);
  });

  it("gives a hire with dependents the family tasks too", async () => {
    const minh = await db.employee.findUniqueOrThrow({ where: { email: "minh.tran@example.com" }, include: { tasks: true } });
    expect(minh.tasks).toHaveLength(templates.length);
  });

  it("sets resident registration 14 days after move-in, and other deadlines from the start date", async () => {
    const ana = await db.employee.findUniqueOrThrow({
      where: { email: "ana.souza@example.com" },
      include: { tasks: { include: { template: true } } },
    });
    const due = (key: string) => formatDateOnly(ana.tasks.find((t) => t.template?.key === key)!.dueDate);
    expect(due("resident-registration")).toBe("2027-01-11"); // moved in 2026-12-28
    expect(due("it-account-setup")).toBe("2027-01-05"); // start date
    expect(due("my-number")).toBe("2027-02-04"); // start + 30
  });

  it("links tasks to their guide article", async () => {
    const task = await db.task.findFirstOrThrow({
      where: { template: { key: "bank-account" } },
      include: { article: true },
    });
    expect(task.article?.slug).toBe("bank-account");
  });
});

describe("re-running the seed", () => {
  it("doesn't duplicate anything and keeps a hire's progress", async () => {
    const task = await db.task.findFirstOrThrow({ where: { employee: { email: "ana.souza@example.com" } } });
    const completedAt = new Date("2027-01-06T01:00:00Z");
    await db.task.update({ where: { id: task.id }, data: { status: "DONE", completedAt } });
    const before = await Promise.all([db.article.count(), db.checklistTemplate.count(), db.user.count(), db.task.count()]);

    await seed(db);

    const after = await Promise.all([db.article.count(), db.checklistTemplate.count(), db.user.count(), db.task.count()]);
    expect(after).toEqual(before);
    const again = await db.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(again.status).toBe("DONE");
    expect(again.completedAt?.toISOString()).toBe(completedAt.toISOString());
  });
});

describe("database rules", () => {
  it("rejects a second employee with the same email", async () => {
    const h = demoHires[0];
    await expect(
      db.employee.create({
        data: {
          ...h,
          startDate: new Date(),
          moveInDate: null,
        },
      }),
    ).rejects.toThrow();
  });

  it("deletes a hire's tasks, conversations and escalations with them", async () => {
    const e = await db.employee.create({
      data: {
        fullName: "Temp Hire",
        email: "temp@example.com",
        nationality: "India",
        startDate: new Date("2027-03-01T00:00:00Z"),
        visaType: "Engineer",
        prefecture: "Tokyo",
        municipality: "Minato-ku",
        tasks: {
          create: {
            titleEn: "t",
            titleJa: "t",
            descriptionEn: "",
            descriptionJa: "",
            category: "COMPANY",
            dueDate: new Date("2027-03-01T00:00:00Z"),
          },
        },
        conversations: { create: { messages: { create: { role: "USER", content: "Hello" } } } },
        escalations: { create: { reason: "visa", summary: "Visa extension question" } },
      },
    });
    await db.employee.delete({ where: { id: e.id } });
    expect(await db.task.count({ where: { employeeId: e.id } })).toBe(0);
    expect(await db.conversation.count({ where: { employeeId: e.id } })).toBe(0);
    expect(await db.escalation.count({ where: { employeeId: e.id } })).toBe(0);
  });

  it("keeps existing tasks when their template is deleted", async () => {
    const t = await db.checklistTemplate.create({
      data: {
        key: "temp-template",
        titleEn: "Temp",
        titleJa: "一時",
        descriptionEn: "",
        descriptionJa: "",
        category: "COMPANY",
        offsetDays: 1,
      },
    });
    const ana = await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" } });
    const task = await db.task.create({
      data: {
        employeeId: ana.id,
        templateId: t.id,
        titleEn: "Temp",
        titleJa: "一時",
        descriptionEn: "",
        descriptionJa: "",
        category: "COMPANY",
        dueDate: new Date("2027-01-06T00:00:00Z"),
      },
    });
    await db.checklistTemplate.delete({ where: { id: t.id } });
    const kept = await db.task.findUniqueOrThrow({ where: { id: task.id } });
    expect(kept.templateId).toBeNull();
    await db.task.delete({ where: { id: task.id } });
  });
});
