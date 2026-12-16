import { describe, it, expect } from "vitest";
import {
  applyStatusChange,
  buildTasks,
  dueDateFor,
  isOverdue,
  progressPercent,
  templateApplies,
  type HireInput,
  type TemplateInput,
} from "@/lib/checklist";
import { formatDateOnly, parseDateOnly } from "@/lib/dates";

function template(overrides: Partial<TemplateInput> = {}): TemplateInput {
  return {
    id: "t1",
    titleEn: "Task",
    titleJa: "タスク",
    descriptionEn: "",
    descriptionJa: "",
    category: "ADMIN",
    offsetDays: 0,
    offsetFrom: "START_DATE",
    requiresDependents: false,
    articleId: null,
    sortOrder: 0,
    active: true,
    ...overrides,
  };
}

const single: HireInput = {
  startDate: parseDateOnly("2027-01-05"),
  moveInDate: parseDateOnly("2026-12-28"),
  hasDependents: false,
};
const family: HireInput = { ...single, hasDependents: true };

describe("templateApplies", () => {
  it("applies an ordinary active template to everyone", () => {
    expect(templateApplies(template(), single)).toBe(true);
    expect(templateApplies(template(), family)).toBe(true);
  });

  it("applies a dependents-only template only to hires with dependents", () => {
    const t = template({ requiresDependents: true });
    expect(templateApplies(t, single)).toBe(false);
    expect(templateApplies(t, family)).toBe(true);
  });

  it("never applies an inactive template", () => {
    expect(templateApplies(template({ active: false }), family)).toBe(false);
  });
});

describe("dueDateFor", () => {
  it("counts from the start date", () => {
    expect(formatDateOnly(dueDateFor(template({ offsetDays: 30 }), single))).toBe("2027-02-04");
  });

  it("counts from the move-in date: resident registration is due 14 days after moving in", () => {
    const t = template({ offsetDays: 14, offsetFrom: "MOVE_IN_DATE" });
    expect(formatDateOnly(dueDateFor(t, single))).toBe("2027-01-11");
  });

  it("falls back to the start date when the move-in date is unknown", () => {
    const t = template({ offsetDays: 14, offsetFrom: "MOVE_IN_DATE" });
    expect(formatDateOnly(dueDateFor(t, { ...single, moveInDate: null }))).toBe("2027-01-19");
  });

  it("allows a deadline on the start date itself", () => {
    expect(formatDateOnly(dueDateFor(template({ offsetDays: 0 }), single))).toBe("2027-01-05");
  });
});

describe("buildTasks", () => {
  const templates = [
    template({ id: "c", sortOrder: 3, offsetDays: 30, titleEn: "My Number" }),
    template({ id: "a", sortOrder: 1, offsetDays: 0, titleEn: "Laptop", articleId: "art-1" }),
    template({ id: "b", sortOrder: 2, requiresDependents: true, titleEn: "Family insurance" }),
    template({ id: "d", sortOrder: 4, active: false, titleEn: "Retired task" }),
  ];

  it("creates one task per applicable template, in sortOrder", () => {
    expect(buildTasks(single, templates).map((t) => t.templateId)).toEqual(["a", "c"]);
    expect(buildTasks(family, templates).map((t) => t.templateId)).toEqual(["a", "b", "c"]);
  });

  it("copies the template's text, category and article link onto the task", () => {
    const [laptop] = buildTasks(single, templates);
    expect(laptop).toMatchObject({ titleEn: "Laptop", titleJa: "タスク", category: "ADMIN", articleId: "art-1" });
  });

  it("returns copies, so later template edits don't change generated tasks", () => {
    const source = [template({ id: "x", titleEn: "Original" })];
    const tasks = buildTasks(single, source);
    source[0].titleEn = "Edited";
    expect(tasks[0].titleEn).toBe("Original");
  });

  it("does not reorder the caller's array", () => {
    const copy = [...templates];
    buildTasks(single, templates);
    expect(templates).toEqual(copy);
  });

  it("returns no tasks when there are no templates", () => {
    expect(buildTasks(single, [])).toEqual([]);
  });
});

describe("isOverdue", () => {
  const today = parseDateOnly("2027-01-10");

  it("is overdue when not finished and the due date has passed", () => {
    expect(isOverdue({ status: "TODO", dueDate: parseDateOnly("2027-01-09") }, today)).toBe(true);
    expect(isOverdue({ status: "IN_PROGRESS", dueDate: parseDateOnly("2027-01-01") }, today)).toBe(true);
  });

  it("is not overdue on the due date itself", () => {
    expect(isOverdue({ status: "TODO", dueDate: today }, today)).toBe(false);
  });

  it("is never overdue once done or skipped", () => {
    const past = parseDateOnly("2027-01-01");
    expect(isOverdue({ status: "DONE", dueDate: past }, today)).toBe(false);
    expect(isOverdue({ status: "SKIPPED", dueDate: past }, today)).toBe(false);
  });
});

describe("progressPercent", () => {
  it("is done tasks / total tasks, rounded down", () => {
    expect(progressPercent([{ status: "DONE" }, { status: "TODO" }, { status: "IN_PROGRESS" }])).toBe(33);
  });

  it("ignores skipped tasks", () => {
    expect(progressPercent([{ status: "DONE" }, { status: "SKIPPED" }])).toBe(100);
  });

  it("is 0 with no tasks or only skipped tasks", () => {
    expect(progressPercent([])).toBe(0);
    expect(progressPercent([{ status: "SKIPPED" }])).toBe(0);
  });
});

describe("applyStatusChange", () => {
  const now = new Date("2027-01-07T03:00:00Z");

  it("moves TODO → IN_PROGRESS → DONE and records the completion time", () => {
    expect(applyStatusChange("TODO", "IN_PROGRESS", now)).toEqual({ status: "IN_PROGRESS", completedAt: null });
    expect(applyStatusChange("IN_PROGRESS", "DONE", now)).toEqual({ status: "DONE", completedAt: now });
  });

  it("clears the completion time when a done task is reopened", () => {
    expect(applyStatusChange("DONE", "TODO", now)).toEqual({ status: "TODO", completedAt: null });
  });

  it("rejects changing to the same status", () => {
    expect(() => applyStatusChange("DONE", "DONE", now)).toThrow(/already DONE/);
  });

  it("rejects going straight from SKIPPED to DONE", () => {
    expect(() => applyStatusChange("SKIPPED", "DONE", now)).toThrow(/Cannot change/);
  });
});
