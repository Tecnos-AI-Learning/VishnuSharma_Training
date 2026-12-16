"use server";
// Public actions: sign in, set a password from a one-time link, sign out. These are the only server
// actions that don't start with requireHr()/requireEmployee(), because nobody is signed in yet.
import { redirect } from "next/navigation";
import { clearSessionCookie, homeFor, readSessionCookie, setSessionCookie } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getSignInLimiter } from "@/lib/rate-limit";
import {
  authenticate,
  consumeSetupToken,
  createSession,
  deleteSession,
  InvalidSetupTokenError,
  WeakPasswordError,
} from "@/lib/sessions";

export interface AuthFormState {
  error?: string;
  email?: string;
}

/** Only same-site paths, so a crafted ?next= can't send people to another website. */
function safeNext(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  return value;
}

export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "").slice(0, 500);
  if (!email || !password) return { error: "Enter your email and password.", email };

  const limiter = getSignInLimiter();
  const wait = limiter.retryAfter(email);
  if (wait > 0) {
    return { error: `Too many failed attempts. Try again in ${Math.ceil(wait / 60000)} minutes.`, email };
  }

  const db = getDb();
  const user = await authenticate(db, email, password);
  if (!user) {
    limiter.recordFailure(email);
    return { error: "Email or password is incorrect.", email };
  }
  limiter.recordSuccess(email);
  const { token, expiresAt } = await createSession(db, user.id);
  await setSessionCookie(token, expiresAt);

  const next = safeNext(formData.get("next"));
  const allowed = next && (user.role === "HR" ? next.startsWith("/hr") : next.startsWith("/me"));
  redirect(allowed ? next : homeFor(user));
}

export async function setPasswordAction(token: string, _prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const db = getDb();
  let user;
  try {
    user = await consumeSetupToken(db, String(token), password, confirm);
  } catch (err) {
    if (err instanceof WeakPasswordError || err instanceof InvalidSetupTokenError) return { error: err.message };
    throw err;
  }
  const session = await createSession(db, user.id);
  await setSessionCookie(session.token, session.expiresAt);
  redirect(homeFor(user));
}

export async function signOutAction(): Promise<void> {
  await deleteSession(getDb(), await readSessionCookie());
  await clearSessionCookie();
  redirect("/login");
}
