// Access checks. Every HR server action, HR page and HR route handler must call requireHr() first.
//
// TEMPORARY (until the login step): there is no sign-in yet, so requireHr() acts as the first HR user
// in the database. This is only acceptable because the app is bound to 127.0.0.1 (see package.json
// "dev"/"start"), so nobody else on the network can reach it. The login step replaces the body of
// this function; callers don't change. tests/lib/hr-actions-guard.test.ts checks every action calls it.
import type { PrismaClient, User } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";

export class NotAuthorizedError extends Error {
  constructor(message = "You don't have access to this page.") {
    super(message);
    this.name = "NotAuthorizedError";
  }
}

export async function requireHr(db: PrismaClient = getDb()): Promise<User> {
  const user = await db.user.findFirst({ where: { role: "HR" }, orderBy: { createdAt: "asc" } });
  if (!user) throw new NotAuthorizedError("No HR user exists yet. Run `npm run db:seed`.");
  return user;
}
