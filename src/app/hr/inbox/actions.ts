"use server";
// Server actions for an HR user's own questions. Each starts with requireHr() (enforced by
// tests/lib/access-guard.test.ts) because any POST request can reach them, and each only touches
// questions sent to the signed-in HR user.
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { NotFoundError } from "@/lib/employees";
import { forwardEscalation, InvalidReplyError, replyToEscalation, setEscalationStatus } from "@/lib/inbox";

const Id = z.string().min(1).max(64);

export interface ReplyFormState {
  status: "idle" | "error";
  message?: string;
  /** What HR typed, kept after an error. */
  text?: string;
}

export async function replyAction(id: string, _prev: ReplyFormState, formData: FormData): Promise<ReplyFormState> {
  const user = await requireHr();
  const escalationId = Id.parse(id);
  const text = String(formData.get("reply") ?? "");
  const close = formData.get("intent") === "close";
  try {
    await replyToEscalation(getDb(), escalationId, { text, authorId: user.id, close });
  } catch (err) {
    if (err instanceof InvalidReplyError) return { status: "error", message: err.message, text };
    if (err instanceof NotFoundError) return { status: "error", message: "This question isn't in your list any more.", text };
    throw err;
  }
  redirect(`/hr/inbox/${escalationId}?saved=${close ? "replied-closed" : "replied"}`);
}

export async function setEscalationStatusAction(id: string, status: string): Promise<void> {
  const user = await requireHr();
  await setEscalationStatus(getDb(), Id.parse(id), user.id, z.enum(["OPEN", "CLOSED"]).parse(status));
  refresh();
}

export interface ForwardFormState {
  message?: string;
}

export async function forwardAction(id: string, _prev: ForwardFormState, formData: FormData): Promise<ForwardFormState> {
  const user = await requireHr();
  const escalationId = Id.parse(id);
  try {
    await forwardEscalation(getDb(), escalationId, user.id, String(formData.get("to") ?? ""));
  } catch (err) {
    if (err instanceof InvalidReplyError) return { message: err.message };
    if (err instanceof NotFoundError) return { message: "This question isn't in your list any more." };
    throw err;
  }
  redirect("/hr/inbox?saved=forwarded");
}
