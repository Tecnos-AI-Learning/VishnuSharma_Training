// Creates a throwaway SQLite database with all migrations applied (and optionally the seed).
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "@/generated/prisma/client";
import { createPrismaClient } from "@/lib/db";
import { seed } from "../../prisma/seed";

const root = path.resolve(import.meta.dirname, "../..");

export interface TestDb {
  db: PrismaClient;
  cleanup: () => Promise<void>;
}

export async function createTestDb({ withSeed = true } = {}): Promise<TestDb> {
  const file = `prisma/test-${process.pid}-${randomBytes(4).toString("hex")}.db`;
  const remove = () => {
    for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(path.join(root, file + suffix), { force: true });
  };
  remove();
  execFileSync(process.execPath, [path.join(root, "node_modules/prisma/build/index.js"), "migrate", "deploy"], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: `file:./${file}` },
    stdio: "pipe",
  });
  const db = createPrismaClient(`file:./${file}`);
  if (withSeed) await seed(db);
  return {
    db,
    cleanup: async () => {
      await db.$disconnect();
      remove();
    },
  };
}
