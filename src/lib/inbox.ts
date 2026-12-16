// The HR inbox: questions the assistant passed to HR (Escalation rows), across all hires.
// HR reads the conversation, replies (the reply appears in the hire's chat as an HR message) and closes them.
import type { PrismaClient } from "@/generated/prisma/client";
import { NotFoundError } from "@/lib/employees";

export const MAX_REPLY_CHARS = 4000;

export const ESCALATION_LABEL: Record<string, string> = {
  visa: "Visa / residence",
  pay: "Pay",
  harassment: "Harassment",
  medical: "Health / medical",
  not_in_sources: "Not in the guides",
  other: "Other",
  requested: "Sent by the hire",
  follow_up: "Follow-up from the hire",
};

/** True when the hire chose to send it to HR (not the assistant's decision). */
export function sentByHire(reason: string): boolean {
  return reason === "requested" || reason === "follow_up";
}

export type InboxFilter = "OPEN" | "CLOSED" | "ALL";

export function parseInboxFilter(value: unknown): InboxFilter {
  return value === "CLOSED" || value === "ALL" ? value : "OPEN";
}

export class InvalidReplyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidReplyError";
  }
}

/** "2026-12-16 11:58" in Japan time. */
export function formatJst(date: Date): string {
  return date.toLocaleString("sv-SE", { timeZone: "Asia/Tokyo" }).slice(0, 16);
}

/** The hire's question that led to an escalation: their last message at or before it. */
function questionBefore(messages: { role: string; content: string; createdAt: Date }[], at: Date): string | null {
  return messages.filter((m) => m.role === "USER" && m.createdAt <= at).at(-1)?.content ?? null;
}

/** Questions sent to one HR person (`hrUserId`). There is no shared list: each HR user sees only theirs. */
export async function listInbox(db: PrismaClient, hrUserId: string, filter: InboxFilter = "OPEN") {
  const rows = await db.escalation.findMany({
    where: { assigneeId: hrUserId, ...(filter === "ALL" ? {} : { status: filter }) },
    // Open questions oldest first (who has waited longest); closed ones newest first.
    orderBy: { createdAt: filter === "OPEN" ? "asc" : "desc" },
    include: {
      employee: { select: { id: true, fullName: true, status: true } },
      conversation: {
        select: {
          messages: { where: { role: { in: ["USER", "HR"] } }, orderBy: { createdAt: "asc" }, select: { role: true, content: true, createdAt: true, sentToHr: true } },
        },
      },
    },
    take: 200,
  });
  return rows.map((e) => {
    const messages = e.conversation?.messages ?? [];
    // The hire wrote to HR again after this question came in, and HR hasn't answered since.
    const lastToOrFromHr = messages.filter((m) => m.role === "HR" || m.sentToHr).at(-1);
    const newMessage = Boolean(lastToOrFromHr && lastToOrFromHr.role === "USER" && lastToOrFromHr.createdAt > e.createdAt);
    return {
      newMessage,
      id: e.id,
      reason: e.reason,
      summary: e.summary,
      status: e.status,
      createdAt: e.createdAt,
      closedAt: e.closedAt,
      employee: e.employee,
      question: questionBefore(messages, e.createdAt),
      replied: Boolean(e.hrReply) || messages.some((m) => m.role === "HR" && m.createdAt > e.createdAt),
    };
  });
}

export async function countOpenEscalations(db: PrismaClient, hrUserId: string): Promise<number> {
  return db.escalation.count({ where: { status: "OPEN", assigneeId: hrUserId } });
}

/**
 * One question with its hire and the whole conversation, for the HR detail page. Null unless it was
 * sent to `hrUserId`: someone else's question looks exactly like a missing one.
 */
export async function getInboxItem(db: PrismaClient, id: string, hrUserId: string) {
  const e = await db.escalation.findFirst({
    where: { id, assigneeId: hrUserId },
    include: {
      employee: { select: { id: true, fullName: true, email: true, status: true, preferredLanguage: true } },
      conversation: {
        select: {
          id: true,
          messages: {
            orderBy: { createdAt: "asc" },
            select: { id: true, role: true, content: true, citations: true, createdAt: true, author: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!e) return null;
  const messages = e.conversation?.messages ?? [];
  return { ...e, question: questionBefore(messages, e.createdAt) };
}

/**
 * Posts HR's reply into the hire's conversation (so it shows in their chat) and records it on the
 * question. With `close`, also closes it. Only the HR person the question was sent to can reply
 * (`authorId`). Replies need a conversation to go into.
 */
export async function replyToEscalation(db: PrismaClient, id: string, input: { text: string; authorId: string; close?: boolean }) {
  const text = input.text.trim();
  if (!text) throw new InvalidReplyError("Write a reply first.");
  if (text.length > MAX_REPLY_CHARS) throw new InvalidReplyError(`Replies can be at most ${MAX_REPLY_CHARS} characters.`);
  const e = await db.escalation.findFirst({ where: { id, assigneeId: input.authorId }, select: { conversationId: true } });
  if (!e) throw new NotFoundError("Question");
  const conversationId = e.conversationId;
  if (!conversationId) throw new InvalidReplyError("This conversation no longer exists, so the reply can't be shown to the hire. Contact them directly.");
  const now = new Date();
  await db.$transaction([
    db.message.create({ data: { conversationId, role: "HR", content: text, authorId: input.authorId, createdAt: now } }),
    db.conversation.update({ where: { id: conversationId }, data: { updatedAt: now } }),
    db.escalation.update({
      where: { id },
      data: { hrReply: text, ...(input.close ? { status: "CLOSED", closedAt: now } : {}) },
    }),
  ]);
}

/** Closes or reopens one of `hrUserId`'s own questions. */
export async function setEscalationStatus(db: PrismaClient, id: string, hrUserId: string, status: "OPEN" | "CLOSED") {
  const found = await db.escalation.updateMany({
    where: { id, assigneeId: hrUserId },
    data: { status, closedAt: status === "CLOSED" ? new Date() : null },
  });
  if (found.count === 0) throw new NotFoundError("Question");
}

/**
 * Hands one of `hrUserId`'s questions to a colleague (e.g. before a holiday). It leaves the sender's
 * list and appears, open, in the colleague's. The hire's later messages in that conversation go to the
 * colleague too.
 */
export async function forwardEscalation(db: PrismaClient, id: string, hrUserId: string, toUserId: string) {
  if (toUserId === hrUserId) throw new InvalidReplyError("Choose a colleague to forward it to.");
  if ((await db.user.findUnique({ where: { id: toUserId }, select: { role: true } }))?.role !== "HR") {
    throw new InvalidReplyError("Choose a colleague to forward it to.");
  }
  const found = await db.escalation.updateMany({
    where: { id, assigneeId: hrUserId },
    data: { assigneeId: toUserId, status: "OPEN", closedAt: null },
  });
  if (found.count === 0) throw new NotFoundError("Question");
}
