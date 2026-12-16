// Questions go to one HR person: the hire's HR contact by default, or whoever the hire picks.
// Each HR user sees, opens and answers only their own; they can forward one to a colleague.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { ClaudeRunner } from "@/lib/ai/claude-cli";
import { askAssistant, getConversation, listEscalations, sendAnswerToHr, sendToHr } from "@/lib/chat";
import { createEmployee, DuplicateEmailError, NotFoundError, UnknownHrContactError, updateEmployee } from "@/lib/employees";
import { createHrUser, hrChoicesForHire, hrForHire, listHrPeople, listHrTeam } from "@/lib/hr-team";
import {
  countOpenEscalations,
  forwardEscalation,
  getInboxItem,
  InvalidReplyError,
  listInbox,
  replyToEscalation,
  setEscalationStatus,
} from "@/lib/inbox";
import { parseDateOnly } from "@/lib/dates";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
/** The seeded demo HR user: HR contact of every demo hire. */
let demoHr: string;
let kenji: string;
let sara: string;
let ana: string;

const runner = (escalate: boolean): ClaudeRunner => async () => {
  const structured = escalate
    ? { answer: "I've passed this to HR.", quotes: [], escalate: { needed: true, reason: "pay", summary: "Pay question." } }
    : { answer: "A general answer.", quotes: [], escalate: { needed: false, reason: "none", summary: "" } };
  return { text: JSON.stringify(structured), structured, durationMs: 1 };
};

const hireInput = (n: number, hrContactId: string) => ({
  fullName: `Assignment Test ${n}`,
  email: `assignment-${n}@example.com`,
  nationality: "Spain",
  department: null,
  startDate: parseDateOnly("2027-04-01"),
  moveInDate: null,
  visaType: "Engineer",
  prefecture: "Osaka",
  municipality: "Kita-ku",
  hasDependents: false,
  preferredLanguage: "en" as const,
  hrContactId,
});

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  demoHr = (await db.user.findUniqueOrThrow({ where: { email: "hr@example.com" } })).id;
  kenji = (await createHrUser(db, { name: "  Kenji   Sato ", email: "Kenji.Sato@Example.com" })).id;
  sara = (await createHrUser(db, { name: "Sara Lee", email: "sara.lee@example.com" })).id;
  ana = (await db.employee.findUniqueOrThrow({ where: { email: "ana.souza@example.com" } })).id;
}, 120_000);
afterAll(async () => testDb?.cleanup());

describe("the HR team", () => {
  it("adds HR users with a tidy name and lower-case email, and lists them", async () => {
    const k = await db.user.findUniqueOrThrow({ where: { id: kenji } });
    expect(k).toMatchObject({ name: "Kenji Sato", email: "kenji.sato@example.com", role: "HR", passwordHash: null });
    expect((await listHrPeople(db)).map((p) => p.name)).toEqual(["Demo HR Admin", "Kenji Sato", "Sara Lee"]);
    const team = await listHrTeam(db);
    expect(team.find((p) => p.id === demoHr)?.activeHires).toBeGreaterThan(0);
    expect(team.find((p) => p.id === kenji)).toMatchObject({ hasPassword: false, activeHires: 0, openQuestions: 0 });
  });

  it("refuses an email already used by anyone, and bad input", async () => {
    await expect(createHrUser(db, { name: "Dup", email: "HR@example.com" })).rejects.toBeInstanceOf(DuplicateEmailError);
    await expect(createHrUser(db, { name: "Dup", email: "ana.souza@example.com" })).rejects.toBeInstanceOf(DuplicateEmailError);
    await expect(createHrUser(db, { name: "  ", email: "x@example.com" })).rejects.toThrow(/Enter a name/);
    await expect(createHrUser(db, { name: "X", email: "not-an-email" })).rejects.toThrow(/valid email/);
  });
});

describe("a hire's HR contact", () => {
  it("is required to be an HR user, and can be changed", async () => {
    const { employee } = await createEmployee(db, hireInput(1, kenji));
    expect(employee.hrContactId).toBe(kenji);
    await expect(createEmployee(db, hireInput(2, ana))).rejects.toBeInstanceOf(UnknownHrContactError);
    await expect(createEmployee(db, hireInput(3, "missing"))).rejects.toBeInstanceOf(UnknownHrContactError);
    await updateEmployee(db, employee.id, { ...hireInput(1, sara) });
    expect(await hrForHire(db, employee.id)).toBe(sara);
    expect(await hrChoicesForHire(db, employee.id)).toMatchObject({ hrContactId: sara });
  });

  it("falls back to the longest-standing HR user if the contact is missing", async () => {
    const { employee } = await createEmployee(db, hireInput(4, kenji));
    await db.employee.update({ where: { id: employee.id }, data: { hrContactId: null } });
    expect(await hrForHire(db, employee.id)).toBe(demoHr);
  });
});

describe("where questions go", () => {
  it("the assistant's hand-overs and 'Send this answer to HR' go to the hire's contact", async () => {
    const { employee } = await createEmployee(db, hireInput(5, kenji));
    const escalated = await askAssistant(db, runner(true), { employeeId: employee.id, question: "Why was my salary lower?" });
    const answered = await askAssistant(db, runner(false), { employeeId: employee.id, question: "Is there a bonus?" });
    const answer = (await getConversation(db, employee.id, answered.conversationId))!.messages.find((m) => m.role === "ASSISTANT")!;
    await sendAnswerToHr(db, { employeeId: employee.id, messageId: answer.id });

    const assignees = await db.escalation.findMany({ where: { employeeId: employee.id }, select: { assigneeId: true, conversationId: true } });
    expect(assignees).toHaveLength(2);
    expect(assignees.every((e) => e.assigneeId === kenji)).toBe(true);
    expect(assignees.map((e) => e.conversationId).sort()).toEqual([escalated.conversationId, answered.conversationId].sort());
  });

  it("a message to HR goes to the person the hire picked, else their contact; a non-HR pick is ignored", async () => {
    const picked = await sendToHr(db, { employeeId: ana, text: "Question for Sara specifically", hrId: sara });
    const defaulted = await sendToHr(db, { employeeId: ana, text: "Question for my contact" });
    const bogus = await sendToHr(db, { employeeId: ana, text: "Pick is not HR", hrId: ana });
    const who = async (conversationId: string) => (await db.escalation.findFirstOrThrow({ where: { conversationId } })).assigneeId;
    expect(await who(picked.conversationId)).toBe(sara);
    expect(await who(defaulted.conversationId)).toBe(demoHr);
    expect(await who(bogus.conversationId)).toBe(demoHr);
    expect((await getConversation(db, ana, picked.conversationId))?.hrId).toBe(sara);
  });

  it("writing to a second person in the same conversation opens a question for them too", async () => {
    const first = await sendToHr(db, { employeeId: ana, text: "Visa paperwork question", hrId: kenji });
    const again = await sendToHr(db, { employeeId: ana, conversationId: first.conversationId, text: "One more detail", hrId: kenji });
    expect(again.openedQuestion).toBe(false);
    const other = await sendToHr(db, { employeeId: ana, conversationId: first.conversationId, text: "Sara, can you check too?", hrId: sara });
    expect(other.openedQuestion).toBe(true);
    const rows = await db.escalation.findMany({ where: { conversationId: first.conversationId }, orderBy: { createdAt: "asc" } });
    expect(rows.map((e) => e.assigneeId)).toEqual([kenji, sara]);
    expect((await getConversation(db, ana, first.conversationId))?.hrId).toBe(sara);
  });
});

describe("each HR user sees only their own questions", () => {
  it("lists, counts, opens, answers and closes only questions sent to them", async () => {
    const { conversationId } = await sendToHr(db, { employeeId: ana, text: "Only for Sara", hrId: sara });
    const e = await db.escalation.findFirstOrThrow({ where: { conversationId } });

    expect((await listInbox(db, sara, "ALL")).some((x) => x.id === e.id)).toBe(true);
    expect((await listInbox(db, kenji, "ALL")).some((x) => x.id === e.id)).toBe(false);
    expect((await listInbox(db, demoHr, "ALL")).some((x) => x.id === e.id)).toBe(false);
    expect(await countOpenEscalations(db, sara)).toBe((await listInbox(db, sara, "OPEN")).length);

    expect(await getInboxItem(db, e.id, kenji)).toBeNull();
    expect(await getInboxItem(db, e.id, sara)).not.toBeNull();
    await expect(replyToEscalation(db, e.id, { text: "Kenji butting in", authorId: kenji })).rejects.toBeInstanceOf(NotFoundError);
    await expect(setEscalationStatus(db, e.id, kenji, "CLOSED")).rejects.toBeInstanceOf(NotFoundError);
    expect((await getConversation(db, ana, conversationId))?.messages.some((m) => m.role === "HR")).toBe(false);

    await replyToEscalation(db, e.id, { text: "Hi Ana, Sara here.", authorId: sara, close: true });
    expect((await getInboxItem(db, e.id, sara))?.status).toBe("CLOSED");
  });

  it("the hire's page shows each HR user only their own questions", async () => {
    const mine = await listEscalations(db, ana, sara);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((e) => e.assigneeId === sara)).toBe(true);
    expect((await listEscalations(db, ana)).length).toBeGreaterThan(mine.length);
  });
});

describe("forwarding", () => {
  it("moves the question to a colleague, open, and the hire's next message goes to them", async () => {
    const { conversationId } = await sendToHr(db, { employeeId: ana, text: "Kenji, about my housing allowance", hrId: kenji });
    const e = await db.escalation.findFirstOrThrow({ where: { conversationId } });
    await setEscalationStatus(db, e.id, kenji, "CLOSED");

    await forwardEscalation(db, e.id, kenji, sara);
    expect(await getInboxItem(db, e.id, kenji)).toBeNull();
    expect(await getInboxItem(db, e.id, sara)).toMatchObject({ status: "OPEN", closedAt: null });

    const convo = await getConversation(db, ana, conversationId);
    expect(convo?.hrId).toBe(sara);
    const next = await sendToHr(db, { employeeId: ana, conversationId, text: "Any news?", hrId: convo!.hrId });
    expect(next.openedQuestion).toBe(false);
  });

  it("refuses forwarding to yourself, to non-HR users, and others' questions", async () => {
    const { conversationId } = await sendToHr(db, { employeeId: ana, text: "Forward rules", hrId: kenji });
    const e = await db.escalation.findFirstOrThrow({ where: { conversationId } });
    await expect(forwardEscalation(db, e.id, kenji, kenji)).rejects.toBeInstanceOf(InvalidReplyError);
    await expect(forwardEscalation(db, e.id, kenji, ana)).rejects.toBeInstanceOf(InvalidReplyError);
    await expect(forwardEscalation(db, e.id, sara, demoHr)).rejects.toBeInstanceOf(NotFoundError);
    expect((await db.escalation.findUniqueOrThrow({ where: { id: e.id } })).assigneeId).toBe(kenji);
  });
});
