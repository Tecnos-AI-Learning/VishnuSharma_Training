// Checklist templates: the rules every new hire's checklist is generated from (see src/lib/checklist.ts).
// HR manages them at /hr/templates. Every function takes `db` so tests can use a throwaway database.
// Changing a template affects new hires. Existing tasks are copies and keep their wording and dates.
import type { PrismaClient } from "@/generated/prisma/client";
import type { OffsetBase, TaskCategory } from "@/generated/prisma/enums";
import type { TemplateInput } from "@/lib/validation/template";
import { NotFoundError } from "@/lib/employees";

export { NotFoundError };

export class UnknownArticleError extends Error {
  constructor() {
    super("The selected guide no longer exists. Choose another one.");
    this.name = "UnknownArticleError";
  }
}

export const CATEGORY_ORDER: TaskCategory[] = ["ADMIN", "LIFE", "COMPANY"];
export const CATEGORY_LABEL: Record<TaskCategory, string> = {
  ADMIN: "Admin procedures",
  LIFE: "Daily life",
  COMPANY: "Company",
};

/** "On the start date", "3 days after the start date", "2 days before move-in". */
export function describeTiming(offsetDays: number, offsetFrom: OffsetBase): string {
  const base = offsetFrom === "MOVE_IN_DATE" ? "move-in" : "the start date";
  if (offsetDays === 0) return offsetFrom === "MOVE_IN_DATE" ? "On the move-in day" : "On the start date";
  const n = Math.abs(offsetDays);
  return `${n} day${n === 1 ? "" : "s"} ${offsetDays > 0 ? "after" : "before"} ${base}`;
}

/** "Open a bank account" → "open-a-bank-account"; falls back to "task" when nothing usable is left. */
export function slugify(text: string): string {
  const slug = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
  return slug || "task";
}

type Tx = Omit<PrismaClient, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;

async function uniqueKey(tx: Tx, titleEn: string): Promise<string> {
  const base = slugify(titleEn);
  const taken = new Set(
    (await tx.checklistTemplate.findMany({ where: { key: { startsWith: base } }, select: { key: true } })).map((t) => t.key),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

async function assertArticle(tx: Tx, articleId: string | null) {
  if (articleId && !(await tx.article.findUnique({ where: { id: articleId }, select: { id: true } }))) {
    throw new UnknownArticleError();
  }
}

async function nextSortOrder(tx: Tx, category: TaskCategory): Promise<number> {
  const last = await tx.checklistTemplate.findFirst({ where: { category }, orderBy: { sortOrder: "desc" } });
  return (last?.sortOrder ?? -1) + 1;
}

const withArticle = { article: { select: { id: true, slug: true, titleEn: true } } } as const;

export async function listTemplates(db: PrismaClient) {
  const rows = await db.checklistTemplate.findMany({
    include: { ...withArticle, _count: { select: { tasks: true } } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return CATEGORY_ORDER.map((category) => ({ category, templates: rows.filter((r) => r.category === category) }));
}
export type TemplateGroup = Awaited<ReturnType<typeof listTemplates>>[number];

export async function getTemplate(db: PrismaClient, id: string) {
  return db.checklistTemplate.findUnique({ where: { id }, include: withArticle });
}

/** Articles HR can link a template to, for the form's dropdown. */
export async function listArticleOptions(db: PrismaClient) {
  return db.article.findMany({
    select: { id: true, titleEn: true, category: true },
    orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
  });
}

export async function createTemplate(db: PrismaClient, input: TemplateInput) {
  return db.$transaction(async (tx) => {
    await assertArticle(tx, input.articleId);
    const key = await uniqueKey(tx, input.titleEn);
    const sortOrder = await nextSortOrder(tx, input.category);
    return tx.checklistTemplate.create({ data: { ...input, key, sortOrder } });
  });
}

/** Updates a template. Its key never changes; moving it to another category puts it last there. */
export async function updateTemplate(db: PrismaClient, id: string, input: TemplateInput) {
  return db.$transaction(async (tx) => {
    const current = await tx.checklistTemplate.findUnique({ where: { id } });
    if (!current) throw new NotFoundError("Checklist template");
    await assertArticle(tx, input.articleId);
    const sortOrder = current.category === input.category ? current.sortOrder : await nextSortOrder(tx, input.category);
    return tx.checklistTemplate.update({ where: { id }, data: { ...input, sortOrder } });
  });
}

/** Swaps a template with its neighbour in the same category. Does nothing at either end. */
export async function moveTemplate(db: PrismaClient, id: string, direction: "up" | "down"): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const current = await tx.checklistTemplate.findUnique({ where: { id } });
    if (!current) throw new NotFoundError("Checklist template");
    const siblings = await tx.checklistTemplate.findMany({
      where: { category: current.category },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    const i = siblings.findIndex((s) => s.id === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= siblings.length) return false;
    // Renumber the whole category so ties (equal sortOrder) can't make a swap a no-op.
    const order = siblings.map((s) => s.id);
    [order[i], order[j]] = [order[j], order[i]];
    const base = siblings[0].sortOrder;
    for (const [n, templateId] of order.entries()) {
      await tx.checklistTemplate.update({ where: { id: templateId }, data: { sortOrder: base + n } });
    }
    return true;
  });
}

export async function setTemplateActive(db: PrismaClient, id: string, active: boolean) {
  const found = await db.checklistTemplate.findUnique({ where: { id }, select: { id: true } });
  if (!found) throw new NotFoundError("Checklist template");
  return db.checklistTemplate.update({ where: { id }, data: { active } });
}
