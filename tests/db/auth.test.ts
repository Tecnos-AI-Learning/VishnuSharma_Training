import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { createEmployee, setEmployeeStatus } from "@/lib/employees";
import { parseDateOnly } from "@/lib/dates";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/passwords";
import {
  authenticate,
  consumeSetupToken,
  createSession,
  createSetupToken,
  deleteExpired,
  deleteSession,
  getSessionUser,
  InvalidSetupTokenError,
  peekSetupToken,
  SESSION_DAYS,
  SETUP_LINK_DAYS,
  signInStatus,
  WeakPasswordError,
} from "@/lib/sessions";
import { createTestDb, type TestDb } from "../helpers/test-db";

let testDb: TestDb;
let db: PrismaClient;
let hrId: string;
const DAY = 24 * 60 * 60 * 1000;
const PW = "correct horse battery";

let n = 0;
async function newHire() {
  n++;
  const { employee } = await createEmployee(db, {
    fullName: `Auth Test ${n}`,
    email: `auth-test-${n}@example.com`,
    nationality: "Kenya",
    department: null,
    startDate: parseDateOnly("2027-06-01"),
    moveInDate: null,
    visaType: "Engineer",
    prefecture: "Tokyo",
    municipality: "Minato-ku",
    hasDependents: false,
    preferredLanguage: "ja",
    hrContactId: hrId,
  });
  return { employeeId: employee.id, userId: employee.userId!, email: employee.email };
}

async function withPassword() {
  const hire = await newHire();
  const { token } = await createSetupToken(db, hire.userId);
  await consumeSetupToken(db, token, PW, PW);
  return hire;
}

beforeAll(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  hrId = (await db.user.findUniqueOrThrow({ where: { email: "hr@example.com" } })).id;
}, 120_000);
afterAll(async () => testDb?.cleanup());

describe("passwords", () => {
  it("hashes with a random salt and verifies", async () => {
    const a = await hashPassword(PW);
    const b = await hashPassword(PW);
    expect(a).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain(PW);
    expect(await verifyPassword(PW, a)).toBe(true);
    expect(await verifyPassword(PW + "x", a)).toBe(false);
  });

  it("treats full-width and half-width characters the same", async () => {
    expect(await verifyPassword("ｐａｓｓｗｏｒｄ１２３４", await hashPassword("password1234"))).toBe(true);
  });

  it("rejects malformed stored hashes instead of crashing", async () => {
    expect(await verifyPassword(PW, "")).toBe(false);
    expect(await verifyPassword(PW, "md5$abc")).toBe(false);
    expect(await verifyPassword(PW, "scrypt$x$y$z$$")).toBe(false);
  });

  it("has a minimum length and checks the confirmation", () => {
    expect(passwordProblem("short")).toMatch(/at least 10/);
    expect(passwordProblem(" ".repeat(12))).toMatch(/only spaces/);
    expect(passwordProblem("long enough pw", "different pw")).toMatch(/don't match/);
    expect(passwordProblem("long enough pw", "long enough pw")).toBeNull();
  });
});

describe("setup links", () => {
  it("lets a new hire choose a password once", async () => {
    const hire = await newHire();
    expect((await signInStatus(db, hire.userId)).hasPassword).toBe(false);
    const { token, expiresAt } = await createSetupToken(db, hire.userId);
    expect(expiresAt.getTime() - Date.now()).toBeGreaterThan((SETUP_LINK_DAYS - 0.01) * DAY);
    expect(await peekSetupToken(db, token)).toMatchObject({ email: hire.email, hasPassword: false });

    const user = await consumeSetupToken(db, token, PW, PW);
    expect(user).toMatchObject({ role: "EMPLOYEE", employeeId: hire.employeeId, locale: "ja" });
    expect((await signInStatus(db, hire.userId)).hasPassword).toBe(true);

    expect(await peekSetupToken(db, token)).toBeNull();
    await expect(consumeSetupToken(db, token, PW, PW)).rejects.toBeInstanceOf(InvalidSetupTokenError);
  });

  it("stores only a hash of the token", async () => {
    const hire = await newHire();
    const { token } = await createSetupToken(db, hire.userId);
    const rows = await db.setupToken.findMany({ where: { userId: hire.userId } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toContain(token);
    expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("stops older unused links working when a new one is made", async () => {
    const hire = await newHire();
    const first = await createSetupToken(db, hire.userId);
    const second = await createSetupToken(db, hire.userId);
    expect(await peekSetupToken(db, first.token)).toBeNull();
    expect(await peekSetupToken(db, second.token)).not.toBeNull();
  });

  it("rejects expired links", async () => {
    const hire = await newHire();
    const { token } = await createSetupToken(db, hire.userId, new Date(Date.now() - (SETUP_LINK_DAYS + 1) * DAY));
    expect(await peekSetupToken(db, token)).toBeNull();
    await expect(consumeSetupToken(db, token, PW, PW)).rejects.toBeInstanceOf(InvalidSetupTokenError);
  });

  it("rejects weak or mismatched passwords without using up the link", async () => {
    const hire = await newHire();
    const { token } = await createSetupToken(db, hire.userId);
    await expect(consumeSetupToken(db, token, "short", "short")).rejects.toBeInstanceOf(WeakPasswordError);
    await expect(consumeSetupToken(db, token, PW, PW + "!")).rejects.toBeInstanceOf(WeakPasswordError);
    expect(await peekSetupToken(db, token)).not.toBeNull();
  });

  it("rejects unknown tokens", async () => {
    expect(await peekSetupToken(db, "made-up")).toBeNull();
    await expect(consumeSetupToken(db, "made-up", PW, PW)).rejects.toBeInstanceOf(InvalidSetupTokenError);
  });

  it("a reset link signs the user out everywhere else", async () => {
    const hire = await withPassword();
    const old = await createSession(db, hire.userId);
    const { token } = await createSetupToken(db, hire.userId);
    await consumeSetupToken(db, token, "a brand new password", "a brand new password");
    expect(await getSessionUser(db, old.token)).toBeNull();
    expect(await authenticate(db, hire.email, PW)).toBeNull();
    expect(await authenticate(db, hire.email, "a brand new password")).not.toBeNull();
  });

  it("can't be used by an archived hire", async () => {
    const hire = await newHire();
    const { token } = await createSetupToken(db, hire.userId);
    await setEmployeeStatus(db, hire.employeeId, "ARCHIVED");
    expect(await peekSetupToken(db, token)).toBeNull();
  });
});

describe("authenticate", () => {
  it("accepts the right password, with any email capitalisation", async () => {
    const hire = await withPassword();
    expect(await authenticate(db, hire.email.toUpperCase(), PW)).toMatchObject({ role: "EMPLOYEE", employeeId: hire.employeeId });
  });

  it("rejects a wrong password, an unknown email, and an account with no password yet", async () => {
    const hire = await withPassword();
    const noPassword = await newHire();
    expect(await authenticate(db, hire.email, "wrong password!!")).toBeNull();
    expect(await authenticate(db, "nobody@example.com", PW)).toBeNull();
    expect(await authenticate(db, noPassword.email, PW)).toBeNull();
  });

  it("rejects archived hires", async () => {
    const hire = await withPassword();
    await setEmployeeStatus(db, hire.employeeId, "ARCHIVED");
    expect(await authenticate(db, hire.email, PW)).toBeNull();
  });

  it("signs in HR", async () => {
    const { token } = await createSetupToken(db, hrId);
    await consumeSetupToken(db, token, PW, PW);
    expect(await authenticate(db, "hr@example.com", PW)).toMatchObject({ role: "HR", employeeId: null });
  });
});

describe("sessions", () => {
  it("finds the user for a valid token, and nothing after sign-out", async () => {
    const hire = await withPassword();
    const { token, expiresAt } = await createSession(db, hire.userId);
    expect(expiresAt.getTime() - Date.now()).toBeGreaterThan((SESSION_DAYS - 0.01) * DAY);
    expect(await getSessionUser(db, token)).toMatchObject({ employeeId: hire.employeeId });
    await deleteSession(db, token);
    expect(await getSessionUser(db, token)).toBeNull();
  });

  it("ignores missing and unknown tokens", async () => {
    expect(await getSessionUser(db, undefined)).toBeNull();
    expect(await getSessionUser(db, "nope")).toBeNull();
  });

  it("expires, and removes the expired row", async () => {
    const hire = await withPassword();
    const { token } = await createSession(db, hire.userId, new Date(Date.now() - (SESSION_DAYS + 1) * DAY));
    expect(await getSessionUser(db, token)).toBeNull();
    expect(await db.session.count({ where: { userId: hire.userId } })).toBe(0);
  });

  it("ends immediately when HR archives the hire, and works again when restored", async () => {
    const hire = await withPassword();
    const { token } = await createSession(db, hire.userId);
    await setEmployeeStatus(db, hire.employeeId, "ARCHIVED");
    expect(await getSessionUser(db, token)).toBeNull();
    await setEmployeeStatus(db, hire.employeeId, "ACTIVE");
    expect(await getSessionUser(db, token)).not.toBeNull();
  });

  it("cleans up expired sessions and links", async () => {
    const hire = await newHire();
    const past = new Date(Date.now() - 30 * DAY);
    await createSession(db, hire.userId, past);
    await createSetupToken(db, hire.userId, past);
    await deleteExpired(db);
    expect(await db.session.count({ where: { userId: hire.userId } })).toBe(0);
    expect(await db.setupToken.count({ where: { userId: hire.userId } })).toBe(0);
  });
});
