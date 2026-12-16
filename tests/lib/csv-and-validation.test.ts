import { describe, it, expect } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";
import { formatDateOnly } from "@/lib/dates";
import { parseEmployeeForm } from "@/lib/validation/employee";

describe("CSV", () => {
  it("starts with a UTF-8 byte-order mark and uses CRLF line endings", () => {
    const csv = toCsv(["a", "b"], [["1", "2"]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toBe("a,b\r\n1,2\r\n");
  });

  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("Souza, Ana")).toBe('"Souza, Ana"');
    expect(csvCell('the "big" one')).toBe('"the ""big"" one"');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
  });

  it("keeps Japanese text as-is", () => {
    expect(csvCell("新宿区")).toBe("新宿区");
  });

  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+81 90")).toBe("'+81 90");
    expect(csvCell("@user")).toBe("'@user");
    expect(csvCell("-5")).toBe("'-5");
  });

  it("does not alter numbers", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(42)).toBe("42");
  });

  it("formats dates, booleans and blanks", () => {
    expect(csvCell(new Date("2027-01-05T00:00:00Z"))).toBe("2027-01-05");
    expect(csvCell(true)).toBe("yes");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("quotes values with leading or trailing spaces so they survive", () => {
    expect(csvCell(" padded ")).toBe('" padded "');
  });
});

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const valid = {
  fullName: "  Ana Souza ",
  email: " Ana.Souza@Example.com ",
  nationality: "Brazil",
  department: "",
  startDate: "2027-01-05",
  moveInDate: "",
  visaType: "Engineer",
  prefecture: "Tokyo",
  municipality: "Shinjuku-ku",
  preferredLanguage: "en",
  hrContactId: "hr-user-1",
};

describe("employee form validation", () => {
  it("accepts a valid form, trimming text and lower-casing the email", () => {
    const r = parseEmployeeForm(form(valid));
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.fullName).toBe("Ana Souza");
    expect(r.data.email).toBe("ana.souza@example.com");
    expect(r.data.department).toBeNull();
    expect(r.data.moveInDate).toBeNull();
    expect(formatDateOnly(r.data.startDate)).toBe("2027-01-05");
    expect(r.data.hasDependents).toBe(false);
  });

  it("reads the dependents checkbox and an optional move-in date", () => {
    const r = parseEmployeeForm(form({ ...valid, hasDependents: "on", moveInDate: "2026-12-28", department: "Sales" }));
    expect(r.success && r.data.hasDependents).toBe(true);
    expect(r.success && formatDateOnly(r.data.moveInDate!)).toBe("2026-12-28");
    expect(r.success && r.data.department).toBe("Sales");
  });

  it("reports every missing required field", () => {
    const r = parseEmployeeForm(form({}));
    expect(r.success).toBe(false);
    if (r.success) return;
    for (const f of ["fullName", "email", "nationality", "startDate", "visaType", "prefecture", "municipality", "preferredLanguage", "hrContactId"]) {
      expect(r.fieldErrors, f).toHaveProperty(f);
    }
  });

  it.each([
    ["email", "not-an-email", /valid email/],
    ["startDate", "2027-02-30", /valid date/],
    ["startDate", "next monday", /valid date/],
    ["moveInDate", "31/12/2026", /valid date/],
    ["preferredLanguage", "fr", /English or Japanese/],
    ["hrContactId", "  ", /HR contact/],
    ["fullName", "x".repeat(101), /100 characters/],
  ])("rejects %s = %j", (field, value, message) => {
    const r = parseEmployeeForm(form({ ...valid, [field]: value }));
    expect(r.success).toBe(false);
    if (r.success) return;
    expect(r.fieldErrors[field as keyof typeof r.fieldErrors]?.join(" ")).toMatch(message);
  });

  it("treats a blank name as missing", () => {
    const r = parseEmployeeForm(form({ ...valid, fullName: "   " }));
    expect(!r.success && r.fieldErrors.fullName?.[0]).toMatch(/required/);
  });
});
