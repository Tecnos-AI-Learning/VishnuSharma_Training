// Loads starter content (guide articles, checklist templates) and fictional demo users.
// Safe to run repeatedly: content is upserted by slug/key/email, and existing tasks keep their status.
// Run with `npx prisma db seed` (or automatically by `prisma migrate reset`).
import "dotenv/config";
import type { PrismaClient } from "../src/generated/prisma/client";
import { createPrismaClient } from "../src/lib/db";
import { buildTasks } from "../src/lib/checklist";
import { parseDateOnly } from "../src/lib/dates";
import { articles } from "./seed-data/articles";
import { templates } from "./seed-data/templates";
import { demoHires, demoHrUser } from "./seed-data/demo";

export async function seed(db: PrismaClient): Promise<void> {
  // Articles. Updating content resets `reviewed`: changed text needs checking again.
  const articleIds = new Map<string, string>();
  for (const [i, a] of articles.entries()) {
    const data = { ...a, sortOrder: i };
    const row = await db.article.upsert({ where: { slug: a.slug }, create: data, update: data });
    articleIds.set(a.slug, row.id);
  }

  // Templates.
  for (const [i, t] of templates.entries()) {
    const { articleSlug, ...fields } = t;
    let articleId: string | null = null;
    if (articleSlug) {
      articleId = articleIds.get(articleSlug) ?? null;
      if (!articleId) throw new Error(`Template "${t.key}" links to unknown article "${articleSlug}"`);
    }
    const data = { ...fields, requiresDependents: t.requiresDependents ?? false, articleId, sortOrder: i };
    // Create-only: HR edits templates in the app (/hr/templates), and re-seeding must not undo them.
    await db.checklistTemplate.upsert({ where: { key: t.key }, create: data, update: {} });
  }

  // Demo HR user (every demo hire's HR contact).
  const hrUser = await db.user.upsert({
    where: { email: demoHrUser.email },
    create: { ...demoHrUser, role: "HR" },
    update: {},
  });

  // Demo hires, each with a login and a generated checklist.
  const activeTemplates = await db.checklistTemplate.findMany({ where: { active: true } });
  for (const h of demoHires) {
    const user = await db.user.upsert({
      where: { email: h.email },
      create: { email: h.email, name: h.fullName, role: "EMPLOYEE", locale: h.preferredLanguage },
      update: {},
    });
    const hire = {
      ...h,
      startDate: parseDateOnly(h.startDate),
      moveInDate: h.moveInDate ? parseDateOnly(h.moveInDate) : null,
    };
    const employee = await db.employee.upsert({
      where: { email: h.email },
      create: { ...hire, userId: user.id, hrContactId: hrUser.id },
      update: {},
    });
    for (const task of buildTasks(employee, activeTemplates)) {
      await db.task.upsert({
        where: { employeeId_templateId: { employeeId: employee.id, templateId: task.templateId } },
        create: { ...task, employeeId: employee.id },
        update: {}, // never overwrite a hire's progress
      });
    }
  }
}

async function main() {
  const db = createPrismaClient();
  try {
    await seed(db);
    const [a, t, e, k] = await Promise.all([
      db.article.count(),
      db.checklistTemplate.count(),
      db.employee.count(),
      db.task.count(),
    ]);
    console.log(`Seeded: ${a} articles, ${t} checklist templates, ${e} demo hires, ${k} tasks.`);
  } finally {
    await db.$disconnect();
  }
}

// Only run when executed directly (the tests import `seed` without running main).
if (process.argv[1] && /seed\.ts$/.test(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
