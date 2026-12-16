"use server";
// Server actions for the HR team page. Each starts with requireHr() (enforced by
// tests/lib/access-guard.test.ts) because any POST request can reach them.
import { refresh } from "next/cache";
import { z } from "zod";
import { appBaseUrl } from "@/lib/app-url";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { DuplicateEmailError } from "@/lib/employees";
import { createHrUser } from "@/lib/hr-team";
import { createSetupToken } from "@/lib/sessions";
import type { SignInLinkState } from "@/app/hr/employees/actions";

export interface AddHrState {
  message?: string;
  /** Kept after an error. */
  values?: { name: string; email: string };
  /** Set after adding someone, so the form clears. */
  added?: string;
}

export async function addHrMemberAction(_prev: AddHrState, formData: FormData): Promise<AddHrState> {
  await requireHr();
  const values = { name: String(formData.get("name") ?? ""), email: String(formData.get("email") ?? "") };
  try {
    const user = await createHrUser(getDb(), values);
    refresh();
    return { added: user.name };
  } catch (err) {
    if (err instanceof DuplicateEmailError) return { message: err.message, values };
    if (err instanceof Error && /^Enter /.test(err.message)) return { message: err.message, values };
    throw err;
  }
}

/**
 * A one-time sign-in link for a colleague who hasn't set a password yet. Once they have one, links
 * aren't offered here (a link resets the password, so one HR user could take over another's account);
 * a forgotten HR password is reset with `npm run auth:link` on this PC.
 */
export async function createHrSignInLinkAction(userId: string): Promise<SignInLinkState> {
  await requireHr();
  const db = getDb();
  const user = await db.user.findUnique({ where: { id: z.string().min(1).max(64).parse(userId) }, select: { role: true, passwordHash: true } });
  if (user?.role !== "HR" || user.passwordHash) return { error: "A sign-in link can only be made for a colleague who hasn't set a password yet." };
  const { token, expiresAt } = await createSetupToken(db, userId);
  refresh();
  return { link: `${await appBaseUrl()}/welcome/${token}`, expiresAt: expiresAt.toISOString() };
}
