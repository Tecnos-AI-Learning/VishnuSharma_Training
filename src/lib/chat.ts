// The onboarding assistant's chat: find relevant guide sections, ask Claude (through the Claude Code
// CLI, see src/lib/ai/claude-cli.ts), keep only quotes that really appear in the sources, store the
// exchange, and hand questions to HR when Claude says so.
// Every function is scoped to one hire's employeeId, which callers take from requireEmployee().
import type { PrismaClient } from "@/generated/prisma/client";
import { answerJsonSchema, parseAnswer, verifyQuotes, type Answer, type Source } from "@/lib/ai/answer-schema";
import { ASSISTANT_SYSTEM_PROMPT, buildUserPrompt, type HistoryMessage } from "@/lib/ai/assistant-prompt";
import type { ClaudeRunner } from "@/lib/ai/claude-cli";
import { formatDateOnly } from "@/lib/dates";
import { NotFoundError } from "@/lib/employees";
import { hrForHire, isHrUser } from "@/lib/hr-team";
import { detectLang, getKnowledgeIndex } from "@/lib/knowledge/search";

export const MAX_QUESTION_CHARS = 2000;
/** Earlier messages sent along with each question. */
const HISTORY_MESSAGES = 6;
const SOURCES_PER_QUESTION = 6;

export class InvalidQuestionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidQuestionError";
  }
}

/**
 * A quote shown under an answer. Stored as JSON in Message.citations. Quotes from a guide carry its
 * slug (linked); quotes from an HR-uploaded document carry its documentId (hires can't open documents).
 */
export interface Citation {
  slug?: string;
  documentId?: string;
  title: string;
  quote: string;
}

export const DOCUMENT_SOURCE_PREFIX = "Company document: ";

export type EscalationReason = Answer["escalate"]["reason"];

export interface AskResult {
  conversationId: string;
  answer: string;
  citations: Citation[];
  escalated: { reason: EscalationReason } | null;
}

function checkQuestion(question: string): string {
  const q = question.trim();
  if (!q) throw new InvalidQuestionError("Type a question first.");
  if (q.length > MAX_QUESTION_CHARS) throw new InvalidQuestionError(`Questions can be at most ${MAX_QUESTION_CHARS} characters.`);
  return q;
}

export async function askAssistant(
  db: PrismaClient,
  runner: ClaudeRunner,
  input: { employeeId: string; conversationId?: string | null; question: string },
): Promise<AskResult> {
  const question = checkQuestion(input.question);

  const conversation = input.conversationId
    ? await db.conversation.findUnique({
        where: { id: input.conversationId },
        include: { messages: { orderBy: { createdAt: "desc" }, take: HISTORY_MESSAGES } },
      })
    : null;
  // Someone else's conversation looks exactly like a missing one.
  if (input.conversationId && (!conversation || conversation.employeeId !== input.employeeId)) throw new NotFoundError("Conversation");

  const employee = await db.employee.findUnique({
    where: { id: input.employeeId },
    include: { tasks: { where: { status: { in: ["TODO", "IN_PROGRESS"] } }, orderBy: { dueDate: "asc" }, take: 8 } },
  });
  if (!employee) throw new NotFoundError("Employee");

  const history: HistoryMessage[] = (conversation?.messages ?? [])
    .slice()
    .reverse()
    .map((m) => ({
      role: m.role === "USER" ? "employee" : m.role === "HR" ? "hr" : "assistant",
      text: m.sentToHr ? `(to HR) ${m.content}` : m.content,
    }));

  // Search with the question plus the previous question, so follow-ups ("what do I bring?") still find the topic.
  const previousQuestion = [...history].reverse().find((m) => m.role === "employee")?.text ?? "";
  const lang = detectLang(question);
  const index = await getKnowledgeIndex(db);
  const hits = index.search(`${question} ${previousQuestion}`, { limit: SOURCES_PER_QUESTION, lang });
  const sources: (Source & { slug?: string; label: string })[] = hits.map((h, i) => {
    const s = h.section;
    const label = s.heading ? `${s.articleTitle} › ${s.heading}` : s.articleTitle;
    return {
      id: `S${i + 1}`,
      title: s.documentId ? `${DOCUMENT_SOURCE_PREFIX}${label}` : label,
      label,
      text: s.text,
      articleId: s.articleId,
      documentId: s.documentId,
      slug: s.slug,
    };
  });

  const prompt = buildUserPrompt(
    question,
    sources,
    {
      name: employee.fullName,
      prefecture: employee.prefecture,
      municipality: employee.municipality,
      startDate: formatDateOnly(employee.startDate),
      openTasks: employee.tasks.map((t) => (lang === "ja" ? t.titleJa : t.titleEn)),
    },
    history,
  );

  const result = await runner({ prompt, systemPrompt: ASSISTANT_SYSTEM_PROMPT, jsonSchema: answerJsonSchema });
  const answer = parseAnswer(result.structured);

  const citations: Citation[] = verifyQuotes(answer, sources).map((v) => {
    const src = v.source as (typeof sources)[number];
    return src.documentId
      ? { documentId: src.documentId, title: src.label, quote: v.quote }
      : { slug: src.slug, title: src.label, quote: v.quote };
  });
  const escalate = answer.escalate.needed && answer.escalate.reason !== "none" ? answer.escalate : null;

  // Questions passed to HR go to the hire's HR contact.
  const assigneeId = escalate ? await hrForHire(db, input.employeeId) : null;

  // Store everything only once Claude has answered, so a failed call leaves no half-finished exchange.
  const conversationId = await db.$transaction(async (tx) => {
    const id =
      conversation?.id ??
      (
        await tx.conversation.create({
          data: { employeeId: input.employeeId, title: question.length > 60 ? `${question.slice(0, 57)}…` : question },
        })
      ).id;
    const asked = new Date();
    await tx.message.create({ data: { conversationId: id, role: "USER", content: question, createdAt: asked } });
    await tx.message.create({
      data: {
        conversationId: id,
        role: "ASSISTANT",
        content: answer.answer,
        citations: JSON.stringify(citations),
        // 1 ms later, so the order is stable even on fast machines.
        createdAt: new Date(asked.getTime() + 1),
      },
    });
    if (escalate) {
      await tx.escalation.create({
        data: {
          employeeId: input.employeeId,
          conversationId: id,
          assigneeId,
          reason: escalate.reason,
          summary: escalate.summary || question,
          // Same time as the answer, so the chat can show the "passed to HR" note under it.
          createdAt: new Date(asked.getTime() + 1),
        },
      });
    }
    await tx.conversation.update({ where: { id }, data: { updatedAt: new Date() } });
    return id;
  });

  return { conversationId, answer: answer.answer, citations, escalated: escalate ? { reason: escalate.reason } : null };
}

/** Escalation reasons for messages the hire sent to HR themselves (the assistant uses the others). */
export const HIRE_SENT_REASONS = ["requested", "follow_up"] as const;

export type Recipient = "assistant" | "hr";

/**
 * Who the hire's next message goes to by default: HR when the conversation's latest message is a reply
 * from HR or the hire's own message to HR (a back-and-forth with HR), otherwise the assistant.
 */
export function defaultRecipient(messages: { role: string; sentToHr: boolean }[]): Recipient {
  const last = messages.at(-1);
  return last && (last.role === "HR" || (last.role === "USER" && last.sentToHr)) ? "hr" : "assistant";
}

/**
 * Sends the hire's message straight to the HR person they chose (the assistant doesn't answer it);
 * without a valid choice, to their HR contact. Starts a conversation if there's none. Opens a question
 * for that person unless one is already open with them in this conversation; then it joins that one.
 */
export async function sendToHr(
  db: PrismaClient,
  input: { employeeId: string; conversationId?: string | null; text: string; hrId?: string | null },
) {
  const text = checkQuestion(input.text);
  const conversation = input.conversationId
    ? await db.conversation.findUnique({
        where: { id: input.conversationId },
        select: {
          employeeId: true,
          escalations: { select: { status: true, assigneeId: true } },
          messages: { where: { role: "HR" }, take: 1, select: { id: true } },
        },
      })
    : null;
  if (input.conversationId && (!conversation || conversation.employeeId !== input.employeeId)) throw new NotFoundError("Conversation");
  const assigneeId = input.hrId && (await isHrUser(db, input.hrId)) ? input.hrId : await hrForHire(db, input.employeeId);
  const alreadyOpen = conversation?.escalations.some((e) => e.status === "OPEN" && e.assigneeId === assigneeId) ?? false;
  const hadHrReply = (conversation?.messages.length ?? 0) > 0;

  return db.$transaction(async (tx) => {
    const id =
      input.conversationId ??
      (await tx.conversation.create({ data: { employeeId: input.employeeId, title: text.length > 60 ? `${text.slice(0, 57)}…` : text } })).id;
    const now = new Date();
    await tx.message.create({ data: { conversationId: id, role: "USER", content: text, sentToHr: true, createdAt: now } });
    if (!alreadyOpen) {
      await tx.escalation.create({
        data: {
          employeeId: input.employeeId,
          conversationId: id,
          assigneeId,
          reason: hadHrReply ? "follow_up" : "requested",
          summary: text.length > 300 ? `${text.slice(0, 297)}…` : text,
          createdAt: now,
        },
      });
    }
    await tx.conversation.update({ where: { id }, data: { updatedAt: now } });
    return { conversationId: id, openedQuestion: !alreadyOpen };
  });
}

/**
 * The hire found an assistant answer wasn't enough: passes that question and answer to HR. The
 * escalation gets the answer's timestamp, so the chat shows the "passed to HR" note under it.
 */
export async function sendAnswerToHr(db: PrismaClient, input: { employeeId: string; messageId: string }) {
  const msg = await db.message.findUnique({
    where: { id: input.messageId },
    include: { conversation: { select: { id: true, employeeId: true, escalations: { select: { createdAt: true } } } } },
  });
  if (!msg || msg.conversation.employeeId !== input.employeeId || msg.role !== "ASSISTANT") throw new NotFoundError("Message");
  if (msg.conversation.escalations.some((e) => e.createdAt.getTime() === msg.createdAt.getTime())) {
    return { conversationId: msg.conversationId, alreadySent: true };
  }
  const question = await db.message.findFirst({
    where: { conversationId: msg.conversationId, role: "USER", createdAt: { lte: msg.createdAt } },
    orderBy: { createdAt: "desc" },
    select: { content: true },
  });
  const assigneeId = await hrForHire(db, input.employeeId);
  const summary = `The hire says the assistant's answer wasn't enough and asks HR to help with: ${question?.content ?? "(question not found)"}`;
  await db.$transaction([
    db.escalation.create({
      data: {
        employeeId: input.employeeId,
        conversationId: msg.conversationId,
        assigneeId,
        reason: "requested",
        summary: summary.length > 500 ? `${summary.slice(0, 497)}…` : summary,
        createdAt: msg.createdAt,
      },
    }),
    db.conversation.update({ where: { id: msg.conversationId }, data: { updatedAt: new Date() } }),
  ]);
  return { conversationId: msg.conversationId, alreadySent: false };
}

/** The hire's conversations, newest first. `hrReplied`: the latest message is a reply from HR. */
export async function listConversations(db: PrismaClient, employeeId: string) {
  const rows = await db.conversation.findMany({
    where: { employeeId },
    select: { id: true, title: true, updatedAt: true, messages: { orderBy: { createdAt: "desc" }, take: 1, select: { role: true } } },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
  return rows.map(({ messages, ...c }) => ({ ...c, hrReplied: messages[0]?.role === "HR" }));
}

export interface ChatMessage {
  id: string;
  role: "USER" | "ASSISTANT" | "HR";
  content: string;
  citations: Citation[];
  createdAt: Date;
  /** True for an assistant answer that passed the question to HR. */
  escalated: boolean;
  /** For HR replies: the HR person's name. */
  authorName: string | null;
  /** A hire's message that went to HR instead of the assistant. */
  sentToHr: boolean;
}

/** A hire's own conversation with its messages and escalations, or null (also for someone else's). */
export async function getConversation(db: PrismaClient, employeeId: string, conversationId: string) {
  const c = await db.conversation.findUnique({
    where: { id: conversationId },
    include: {
      messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
      escalations: { select: { id: true, reason: true, status: true, createdAt: true, assigneeId: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!c || c.employeeId !== employeeId) return null;
  const escalatedAt = new Set(c.escalations.map((e) => e.createdAt.getTime()));
  const messages: ChatMessage[] = c.messages.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    citations: parseCitations(m.citations),
    createdAt: m.createdAt,
    escalated: m.role === "ASSISTANT" && escalatedAt.has(m.createdAt.getTime()),
    authorName: m.role === "HR" ? (m.author?.name ?? null) : null,
    sentToHr: m.sentToHr,
  }));
  return {
    id: c.id,
    title: c.title,
    messages,
    escalations: c.escalations,
    defaultTo: defaultRecipient(messages),
    /** The HR person this conversation was last sent to; the HR picker starts on them. */
    hrId: c.escalations.at(-1)?.assigneeId ?? null,
  };
}

export function parseCitations(json: string | null): Citation[] {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (c): c is Citation =>
        (typeof c?.slug === "string" || typeof c?.documentId === "string") &&
        typeof c?.title === "string" &&
        typeof c?.quote === "string",
    );
  } catch {
    return [];
  }
}

/**
 * One hire's questions for HR, newest first. With `assigneeId`, only those sent to that HR person
 * (the HR hire page shows each HR user only their own).
 */
export async function listEscalations(db: PrismaClient, employeeId: string, assigneeId?: string) {
  return db.escalation.findMany({
    where: { employeeId, ...(assigneeId ? { assigneeId } : {}) },
    orderBy: { createdAt: "desc" },
    include: { conversation: { select: { messages: { where: { role: "USER" }, orderBy: { createdAt: "asc" }, select: { content: true, createdAt: true } } } } },
  });
}
