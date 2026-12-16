// Sessions and one-time setup links. Database-only (no cookies here; see src/lib/auth.ts), and every
// function takes `db`, so tests/db/auth.test.ts can run it against a throwaway database.
// Tokens are 32 random bytes; only their SHA-256 hash is stored, so a copy of the database can't be
// used to sign in.
import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import type { Role } from "@/generated/prisma/enums";
import { getDummyHash, hashPassword, passwordProblem, verifyPassword } from "@/lib/passwords";

export const SESSION_DAYS = 14;
export const SETUP_LINK_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export class InvalidSetupTokenError extends Error {
  constructor() {
    super("This sign-in link is invalid, has expired or was already used. Ask HR for a new one.");
    this.name = "InvalidSetupTokenError";
  }
}
export class WeakPasswordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WeakPasswordError";
  }
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  locale: "en" | "ja";
  employeeId: string | null;
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

/** Users who may sign in: HR, and employees whose hire record is active. */
async function signInAllowed(db: PrismaClient, userId: string): Promise<SessionUser | null> {
  const user = await db.user.findUnique({ where: { id: userId }, include: { employee: { select: { id: true, status: true } } } });
  if (!user) return null;
  if (user.role === "EMPLOYEE" && user.employee?.status !== "ACTIVE") return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    locale: user.locale,
    employeeId: user.employee?.id ?? null,
  };
}

/** Checks an email and password. Returns the user, or null (same answer, similar time, for every failure). */
export async function authenticate(db: PrismaClient, email: string, password: string): Promise<SessionUser | null> {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  const ok = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !user.passwordHash || !ok) return null;
  return signInAllowed(db, user.id);
}

export async function createSession(db: PrismaClient, userId: string, now = new Date()) {
  const token = newToken();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * DAY_MS);
  await db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  return { token, expiresAt };
}

/** The signed-in user for a session token, or null if the token is unknown, expired, or the user lost access. */
export async function getSessionUser(db: PrismaClient, token: string | undefined, now = new Date()): Promise<SessionUser | null> {
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!session) return null;
  if (session.expiresAt <= now) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  return signInAllowed(db, session.userId);
}

export async function deleteSession(db: PrismaClient, token: string | undefined) {
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/**
 * Creates a one-time link token that lets the user set their password. Any earlier unused links for the
 * same user stop working, so only the newest link HR handed out is valid.
 */
export async function createSetupToken(db: PrismaClient, userId: string, now = new Date()) {
  const token = newToken();
  const expiresAt = new Date(now.getTime() + SETUP_LINK_DAYS * DAY_MS);
  await db.$transaction([
    db.setupToken.deleteMany({ where: { userId, usedAt: null } }),
    db.setupToken.create({ data: { tokenHash: hashToken(token), userId, expiresAt } }),
  ]);
  return { token, expiresAt };
}

/** Who a setup link is for, without using it. Null if the link can't be used. */
export async function peekSetupToken(db: PrismaClient, token: string, now = new Date()) {
  const row = await db.setupToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!row || row.usedAt || row.expiresAt <= now) return null;
  if (!(await signInAllowed(db, row.userId))) return null;
  return { name: row.user.name, email: row.user.email, hasPassword: Boolean(row.user.passwordHash) };
}

/** Uses a setup link: sets the password, signs out the user's other browsers, and returns the user. */
export async function consumeSetupToken(
  db: PrismaClient,
  token: string,
  password: string,
  confirm: string,
  now = new Date(),
): Promise<SessionUser> {
  const problem = passwordProblem(password, confirm);
  if (problem) throw new WeakPasswordError(problem);
  const passwordHash = await hashPassword(password);
  const userId = await db.$transaction(async (tx) => {
    const row = await tx.setupToken.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.usedAt || row.expiresAt <= now) throw new InvalidSetupTokenError();
    // Mark used only if nobody else used it in the meantime.
    const claimed = await tx.setupToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
    if (claimed.count !== 1) throw new InvalidSetupTokenError();
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId: row.userId } });
    return row.userId;
  });
  const user = await signInAllowed(db, userId);
  if (!user) throw new InvalidSetupTokenError();
  return user;
}

/** Whether a user has set a password yet, and whether they have an unused, unexpired setup link. */
export async function signInStatus(db: PrismaClient, userId: string, now = new Date()) {
  const [user, pending] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } }),
    db.setupToken.findFirst({ where: { userId, usedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: "desc" } }),
  ]);
  return { hasPassword: Boolean(user?.passwordHash), pendingLinkExpiresAt: pending?.expiresAt ?? null };
}

export async function deleteExpired(db: PrismaClient, now = new Date()) {
  await db.session.deleteMany({ where: { expiresAt: { lte: now } } });
  await db.setupToken.deleteMany({ where: { expiresAt: { lte: now } } });
}
