// The HR team: HR user accounts. Each hire has one of them as their HR contact, and each question
// for HR is sent to one of them.
import type { PrismaClient } from "@/generated/prisma/client";
import { DuplicateEmailError } from "@/lib/employees";

export interface HrPerson {
  id: string;
  name: string;
}

/** HR people for pickers (hire form, the hire's "send to" list), by name. */
export async function listHrPeople(db: PrismaClient): Promise<HrPerson[]> {
  return db.user.findMany({ where: { role: "HR" }, select: { id: true, name: true }, orderBy: { name: "asc" } });
}

/** The team page: each HR person with how many active hires they look after and their open questions. */
export async function listHrTeam(db: PrismaClient) {
  const users = await db.user.findMany({
    where: { role: "HR" },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      passwordHash: true,
      createdAt: true,
      _count: { select: { hires: { where: { status: "ACTIVE" } }, assignedEscalations: { where: { status: "OPEN" } } } },
    },
  });
  return users.map(({ passwordHash, _count, ...u }) => ({
    ...u,
    hasPassword: Boolean(passwordHash),
    activeHires: _count.hires,
    openQuestions: _count.assignedEscalations,
  }));
}

/** Adds an HR team member. They sign in through a one-time link, like hires. */
export async function createHrUser(db: PrismaClient, input: { name: string; email: string }) {
  const name = input.name.replace(/\s+/g, " ").trim();
  const email = input.email.trim().toLowerCase();
  if (!name || name.length > 100) throw new Error("Enter a name (up to 100 characters).");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error("Enter a valid email address.");
  if ((await db.user.findUnique({ where: { email } })) || (await db.employee.findUnique({ where: { email } }))) {
    throw new DuplicateEmailError(email);
  }
  return db.user.create({ data: { name, email, role: "HR" }, select: { id: true, name: true, email: true } });
}

/**
 * Who gets a hire's questions when nothing else decides: their HR contact, or (if that's missing,
 * e.g. an old record) the longest-standing HR user, so a question is never left with nobody.
 */
export async function hrForHire(db: Pick<PrismaClient, "employee" | "user">, employeeId: string): Promise<string | null> {
  const e = await db.employee.findUnique({ where: { id: employeeId }, select: { hrContact: { select: { id: true, role: true } } } });
  if (e?.hrContact?.role === "HR") return e.hrContact.id;
  const first = await db.user.findFirst({ where: { role: "HR" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return first?.id ?? null;
}

/** Checks that `id` is an HR user. */
export async function isHrUser(db: Pick<PrismaClient, "user">, id: string): Promise<boolean> {
  return (await db.user.findUnique({ where: { id }, select: { role: true } }))?.role === "HR";
}

/** What the hire's "send to HR" picker needs: the HR team and which of them is the hire's contact. */
export async function hrChoicesForHire(db: PrismaClient, employeeId: string) {
  const [hrPeople, contactId] = await Promise.all([listHrPeople(db), hrForHire(db, employeeId)]);
  return { hrPeople, hrContactId: contactId };
}
