// Access checks (the cookie side of sign-in; the database side is src/lib/sessions.ts).
//
// - Every HR server action, route handler and data-reading page calls `await requireHr()` first.
// - Every employee-portal action and page calls `await requireEmployee()` first.
// tests/lib/access-guard.test.ts fails if one doesn't. Both redirect: to /login when signed out,
// and to the user's own home when they have the wrong role.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/lib/db";
import { getSessionUser, type SessionUser } from "@/lib/sessions";

export const SESSION_COOKIE = "oa_session";

/** The signed-in user for this request, or null. Looked up once per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  // Request-time only: the session check compares expiry with the current time.
  await connection();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return getSessionUser(getDb(), token);
});

export function homeFor(user: Pick<SessionUser, "role">): string {
  return user.role === "HR" ? "/hr/employees" : "/me";
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireHr(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "HR") redirect(homeFor(user));
  return user;
}

export async function requireEmployee(): Promise<SessionUser & { employeeId: string }> {
  const user = await requireUser();
  if (user.role !== "EMPLOYEE" || !user.employeeId) redirect(homeFor(user));
  return { ...user, employeeId: user.employeeId };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // The app is served over plain http on 127.0.0.1. Set SESSION_COOKIE_SECURE=1 if it's ever served over https.
    secure: process.env.SESSION_COOKIE_SECURE === "1",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function readSessionCookie(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}
