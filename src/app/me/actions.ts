"use server";
// Employee-portal actions. Each starts with requireEmployee() (enforced by tests/lib/access-guard.test.ts)
// and only ever touches the signed-in hire's own records.
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  ClaudeError,
  ClaudeNotInstalledError,
  ClaudeNotLoggedInError,
  ClaudeTimeoutError,
  ClaudeUsageLimitError,
  runClaude,
} from "@/lib/ai/claude-cli";
import { requireEmployee } from "@/lib/auth";
import { askAssistant, InvalidQuestionError, MAX_QUESTION_CHARS, sendAnswerToHr, sendToHr } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { NotFoundError } from "@/lib/employees";
import { changeOwnTaskStatus, EMPLOYEE_TASK_STATUSES, setMyLanguage } from "@/lib/portal";
import { portalText } from "@/lib/portal-text";
import { getQuestionLimiter } from "@/lib/rate-limit";

export interface ChatFormState {
  error?: string;
  /** The question to put back in the box after an error. */
  question?: string;
  /** Changes after each answered question, so the form clears itself. */
  sent?: number;
}

/**
 * Asks the assistant. With a conversationId it continues that conversation (which must be the hire's
 * own); without one it starts a new conversation and opens it.
 */
export async function askAction(conversationId: string | null, prev: ChatFormState, formData: FormData): Promise<ChatFormState> {
  const me = await requireEmployee();
  const t = portalText(me.locale);
  const question = String(formData.get("question") ?? "").trim();
  if (!question) return { error: t.errEmpty };
  if (question.length > MAX_QUESTION_CHARS) return { error: t.errTooLong, question };

  const limiter = getQuestionLimiter();
  const wait = limiter.take(me.employeeId);
  if (wait > 0) return { error: t.errRate(Math.ceil(wait / 60000)), question };

  let newConversationId: string | null = null;
  const toHr = formData.get("to") === "hr";
  const id = conversationId ? z.string().max(64).parse(conversationId) : null;
  try {
    // To HR: stored and put in the HR inbox; the assistant doesn't see or answer it.
    const result = toHr
      ? await sendToHr(getDb(), { employeeId: me.employeeId, conversationId: id, text: question, hrId: String(formData.get("hrId") ?? "") || null })
      : await askAssistant(getDb(), runClaude, { employeeId: me.employeeId, conversationId: id, question });
    if (!conversationId) newConversationId = result.conversationId;
  } catch (err) {
    limiter.refund(me.employeeId);
    if (err instanceof InvalidQuestionError) return { error: t.errEmpty, question };
    if (err instanceof NotFoundError) return { error: t.chatNotFound, question };
    // Details for whoever runs the server; the hire gets a plain message.
    console.error("[assistant]", err instanceof Error ? `${err.name}: ${err.message}` : err);
    if (err instanceof ClaudeNotInstalledError || err instanceof ClaudeNotLoggedInError) return { error: t.errUnavailable, question };
    if (err instanceof ClaudeUsageLimitError) return { error: t.errBusy, question };
    if (err instanceof ClaudeTimeoutError) return { error: t.errSlow, question };
    if (err instanceof ClaudeError) return { error: t.errFailed, question };
    return { error: t.errFailed, question };
  }
  if (newConversationId) redirect(`/me/chat/${newConversationId}`);
  refresh();
  return { sent: (prev.sent ?? 0) + 1 };
}

/** "Not enough? Send this to HR" under an assistant answer. Only the hire's own messages. */
export async function sendAnswerToHrAction(messageId: string): Promise<void> {
  const me = await requireEmployee();
  await sendAnswerToHr(getDb(), { employeeId: me.employeeId, messageId: z.string().min(1).max(64).parse(messageId) });
  refresh();
}

export async function changeMyTaskAction(taskId: string, next: string): Promise<void> {
  const me = await requireEmployee();
  await changeOwnTaskStatus(getDb(), me.employeeId, z.string().min(1).max(64).parse(taskId), z.enum(EMPLOYEE_TASK_STATUSES).parse(next));
  refresh();
}

export async function setMyLanguageAction(locale: string): Promise<void> {
  const me = await requireEmployee();
  await setMyLanguage(getDb(), me.id, me.employeeId, z.enum(["en", "ja"]).parse(locale));
  refresh();
}
