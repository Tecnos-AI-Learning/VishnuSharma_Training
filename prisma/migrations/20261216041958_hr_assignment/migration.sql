-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Employee" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "hrContactId" TEXT,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nationality" TEXT NOT NULL,
    "department" TEXT,
    "startDate" DATETIME NOT NULL,
    "moveInDate" DATETIME,
    "visaType" TEXT NOT NULL,
    "prefecture" TEXT NOT NULL,
    "municipality" TEXT NOT NULL,
    "hasDependents" BOOLEAN NOT NULL DEFAULT false,
    "preferredLanguage" TEXT NOT NULL DEFAULT 'en',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Employee_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Employee_hrContactId_fkey" FOREIGN KEY ("hrContactId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Employee" ("createdAt", "department", "email", "fullName", "hasDependents", "id", "moveInDate", "municipality", "nationality", "prefecture", "preferredLanguage", "startDate", "status", "updatedAt", "userId", "visaType") SELECT "createdAt", "department", "email", "fullName", "hasDependents", "id", "moveInDate", "municipality", "nationality", "prefecture", "preferredLanguage", "startDate", "status", "updatedAt", "userId", "visaType" FROM "Employee";
DROP TABLE "Employee";
ALTER TABLE "new_Employee" RENAME TO "Employee";
CREATE UNIQUE INDEX "Employee_userId_key" ON "Employee"("userId");
CREATE UNIQUE INDEX "Employee_email_key" ON "Employee"("email");
CREATE INDEX "Employee_status_idx" ON "Employee"("status");
CREATE INDEX "Employee_hrContactId_idx" ON "Employee"("hrContactId");
CREATE TABLE "new_Escalation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL,
    "conversationId" TEXT,
    "assigneeId" TEXT,
    "reason" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "hrReply" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" DATETIME,
    CONSTRAINT "Escalation_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Escalation_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Escalation_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Escalation" ("closedAt", "conversationId", "createdAt", "employeeId", "hrReply", "id", "reason", "status", "summary") SELECT "closedAt", "conversationId", "createdAt", "employeeId", "hrReply", "id", "reason", "status", "summary" FROM "Escalation";
DROP TABLE "Escalation";
ALTER TABLE "new_Escalation" RENAME TO "Escalation";
CREATE INDEX "Escalation_status_idx" ON "Escalation"("status");
CREATE INDEX "Escalation_assigneeId_status_idx" ON "Escalation"("assigneeId", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Backfill (added by hand): every hire gets an HR contact (the first HR user), and every existing
-- question goes to its hire's HR contact, so nothing becomes invisible after this change.
UPDATE "Employee" SET "hrContactId" = (SELECT "id" FROM "User" WHERE "role" = 'HR' ORDER BY "createdAt" ASC LIMIT 1) WHERE "hrContactId" IS NULL;
UPDATE "Escalation" SET "assigneeId" = (SELECT "hrContactId" FROM "Employee" WHERE "Employee"."id" = "Escalation"."employeeId") WHERE "assigneeId" IS NULL;
