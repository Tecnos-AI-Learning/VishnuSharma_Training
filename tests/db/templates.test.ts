import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { createEmployee, updateEmployee } from "@/lib/employees";
import { parseDateOnly } from "@/lib/dates";
import {
  createTemplate,
  describeTiming,
  getTemplate,
  listTemplates,
  moveTemplate,
  NotFoundError,
  setTemplateActive,
  slugify,
  UnknownArticleError,
  updateTemplate,
} from "@/lib/templates";
import { parseTemplateForm, type TemplateInput } from "@/lib/validation/template";
import type { EmployeeInput } from "@/lib/validation/employee";
import { seed } from "../../prisma/seed";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
/** The seeded demo HR user, every test hire's HR contact. */
let hrContactId: string;

function template(overrides: Partial<TemplateInput> = {}): TemplateInput {
  return {
    titleEn: "Collect your staff ID card",
    titleJa: "社員証を受け取る",
    descriptionEn: "Pick it up from reception.",
    descriptionJa: "受付で受け取ってください。",
    category: "COMPANY",
    offsetDays: 2,
    offsetFrom: "START_DATE",
    requiresDependents: false,
    articleId: null,
    active: true,
    ...overrides,
  };
}

let hireN = 0;
function hire(overrides: Partial<EmployeeInput> = {}): EmployeeInput {
  hireN++;
  return {
    fullName: `Template Test ${hireN}`,
    email: `template-test-${hireN}@example.com`,
    nationality: "Canada",
    department: null,
    startDate: parseDateOnly("2027-05-10"),
    moveInDate: null,
    visaType: "Engineer",
    prefecture: "Tokyo",
    municipality: "Chuo-ku",
    hasDependents: false,
    preferredLanguage: "en",
    hrContactId,
    ...overrides,
  };
}

async function categoryKeys(category: "ADMIN" | "LIFE" | "COMPANY") {
  const groups = await listTemplates(db);
  return groups.find((g) => g.category === category)!.templates.map((t) => t.key);
}

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  hrContactId = (await db.user.findUniqueOrThrow({ where: { email: "hr@example.com" } })).id;
}, 120_000);
afterAll(async () => testDb?.cleanup());

describe("describeTiming", () => {
  it.each([
    [0, "START_DATE", "On the start date"],
    [0, "MOVE_IN_DATE", "On the move-in day"],
    [1, "START_DATE", "1 day after the start date"],
    [14, "MOVE_IN_DATE", "14 days after move-in"],
    [-3, "START_DATE", "3 days before the start date"],
  ] as const)("%i from %s → %s", (days, from, text) => {
    expect(describeTiming(days, from)).toBe(text);
  });
});

describe("slugify", () => {
  it("makes a readable key from the English title", () => {
    expect(slugify("Open a Bank Account!")).toBe("open-a-bank-account");
    expect(slugify("  Café  résumé ")).toBe("cafe-resume");
    expect(slugify("住民登録")).toBe("task");
    expect(slugify("x".repeat(80))).toHaveLength(50);
  });
});

describe("listTemplates", () => {
  it("groups the seeded templates by category in a fixed order", async () => {
    const groups = await listTemplates(db);
    expect(groups.map((g) => g.category)).toEqual(["ADMIN", "LIFE", "COMPANY"]);
    expect(groups.flatMap((g) => g.templates)).toHaveLength(12);
    const reg = groups[0].templates.find((t) => t.key === "resident-registration");
    expect(reg?.article?.slug).toBe("resident-registration");
  });
});

describe("createTemplate", () => {
  it("creates a template with a key from its title, last in its category", async () => {
    const before = await categoryKeys("COMPANY");
    const t = await createTemplate(db, template());
    expect(t.key).toBe("collect-your-staff-id-card");
    expect(await categoryKeys("COMPANY")).toEqual([...before, t.key]);
  });

  it("makes the key unique when the title repeats", async () => {
    const a = await createTemplate(db, template());
    const b = await createTemplate(db, template());
    expect([a.key, b.key]).toEqual(["collect-your-staff-id-card-2", "collect-your-staff-id-card-3"]);
  });

  it("links a guide", async () => {
    const article = await db.article.findUniqueOrThrow({ where: { slug: "horenso" } });
    const t = await createTemplate(db, template({ titleEn: "Read about horenso", articleId: article.id }));
    expect((await getTemplate(db, t.id))?.article?.slug).toBe("horenso");
  });

  it("rejects a guide that doesn't exist", async () => {
    await expect(createTemplate(db, template({ articleId: "missing" }))).rejects.toBeInstanceOf(UnknownArticleError);
  });
});

describe("updateTemplate", () => {
  it("changes content but never the key", async () => {
    const t = await createTemplate(db, template({ titleEn: "Original title" }));
    const updated = await updateTemplate(db, t.id, template({ titleEn: "New title", offsetDays: 9 }));
    expect(updated).toMatchObject({ key: "original-title", titleEn: "New title", offsetDays: 9 });
  });

  it("moves a template to the end of its new category", async () => {
    const t = await createTemplate(db, template({ titleEn: "Category mover" }));
    await updateTemplate(db, t.id, template({ titleEn: "Category mover", category: "LIFE" }));
    expect((await categoryKeys("LIFE")).at(-1)).toBe("category-mover");
    expect(await categoryKeys("COMPANY")).not.toContain("category-mover");
  });

  it("leaves existing hires' tasks unchanged", async () => {
    const t = await createTemplate(db, template({ titleEn: "Copied task" }));
    const { employee } = await createEmployee(db, hire());
    await updateTemplate(db, t.id, template({ titleEn: "Renamed after the fact" }));
    const task = await db.task.findFirstOrThrow({ where: { employeeId: employee.id, templateId: t.id } });
    expect(task.titleEn).toBe("Copied task");
  });

  it("reports a missing template", async () => {
    await expect(updateTemplate(db, "nope", template())).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("moveTemplate", () => {
  it("swaps with the neighbour, and does nothing at either end", async () => {
    const keys = await categoryKeys("ADMIN");
    const first = (await db.checklistTemplate.findUniqueOrThrow({ where: { key: keys[0] } })).id;
    const second = (await db.checklistTemplate.findUniqueOrThrow({ where: { key: keys[1] } })).id;
    const last = (await db.checklistTemplate.findUniqueOrThrow({ where: { key: keys.at(-1)! } })).id;

    expect(await moveTemplate(db, first, "up")).toBe(false);
    expect(await moveTemplate(db, last, "down")).toBe(false);
    expect(await categoryKeys("ADMIN")).toEqual(keys);

    expect(await moveTemplate(db, second, "up")).toBe(true);
    expect(await categoryKeys("ADMIN")).toEqual([keys[1], keys[0], ...keys.slice(2)]);
    await moveTemplate(db, second, "down");
    expect(await categoryKeys("ADMIN")).toEqual(keys);
  });

  it("works when two templates share a sort order", async () => {
    const a = await createTemplate(db, template({ titleEn: "Tie A", category: "LIFE" }));
    const b = await createTemplate(db, template({ titleEn: "Tie B", category: "LIFE" }));
    await db.checklistTemplate.update({ where: { id: b.id }, data: { sortOrder: a.sortOrder } });
    await moveTemplate(db, b.id, "up");
    const keys = await categoryKeys("LIFE");
    expect(keys.indexOf("tie-b")).toBeLessThan(keys.indexOf("tie-a"));
  });

  it("reports a missing template", async () => {
    await expect(moveTemplate(db, "nope", "up")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("activating and deactivating", () => {
  it("a deactivated template isn't given to new hires; reactivating adds it when the hire is next edited", async () => {
    const t = await createTemplate(db, template({ titleEn: "Toggle me" }));
    await setTemplateActive(db, t.id, false);
    const input = hire();
    const { employee } = await createEmployee(db, input);
    expect(await db.task.findFirst({ where: { employeeId: employee.id, templateId: t.id } })).toBeNull();

    await setTemplateActive(db, t.id, true);
    const summary = await updateEmployee(db, employee.id, input);
    expect(summary.added).toBe(1);
    expect(await db.task.findFirst({ where: { employeeId: employee.id, templateId: t.id } })).not.toBeNull();
  });

  it("reports a missing template", async () => {
    await expect(setTemplateActive(db, "nope", false)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("re-running the seed", () => {
  it("keeps HR's edits to seeded templates", async () => {
    const seeded = await db.checklistTemplate.findUniqueOrThrow({ where: { key: "bank-account" } });
    await updateTemplate(db, seeded.id, {
      ...template(),
      titleEn: "Open a bank account (edited by HR)",
      category: seeded.category,
      offsetDays: 40,
    });
    await seed(db);
    const after = await db.checklistTemplate.findUniqueOrThrow({ where: { key: "bank-account" } });
    expect(after).toMatchObject({ titleEn: "Open a bank account (edited by HR)", offsetDays: 40 });
  });
});

describe("template form validation", () => {
  const valid = {
    titleEn: " Get a library card ",
    titleJa: "図書館カードを作る",
    descriptionEn: "",
    descriptionJa: "",
    category: "LIFE",
    offsetDays: "30",
    offsetFrom: "MOVE_IN_DATE",
    articleId: "",
    active: "on",
  };
  const form = (fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    return fd;
  };

  it("accepts a valid form", () => {
    const r = parseTemplateForm(form(valid));
    expect(r.success).toBe(true);
    if (r.success)
      expect(r.data).toMatchObject({ titleEn: "Get a library card", offsetDays: 30, articleId: null, active: true, requiresDependents: false });
  });

  it.each([
    ["titleJa", "", /Japanese title is required/],
    ["offsetDays", "1.5", /whole number/],
    ["offsetDays", "abc", /whole number/],
    ["offsetDays", "400", /between -60 and 365/],
    ["offsetDays", "-61", /between -60 and 365/],
    ["category", "OTHER", /category/],
    ["offsetFrom", "EVENTUALLY", /start date or move-in/],
  ])("rejects %s = %j", (field, value, message) => {
    const r = parseTemplateForm(form({ ...valid, [field]: value }));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.fieldErrors[field as keyof typeof r.fieldErrors]?.join(" ")).toMatch(message);
  });

  it("accepts negative days (before the date) and an unticked active box", () => {
    const r = parseTemplateForm(form({ ...valid, offsetDays: "-7", active: "" }));
    expect(r.success && r.data.offsetDays).toBe(-7);
    expect(r.success && r.data.active).toBe(false);
  });
});
