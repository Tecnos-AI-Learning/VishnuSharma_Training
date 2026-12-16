import { describe, it, expect } from "vitest";
import { addDays, formatDateOnly, parseDateOnly, todayInJapan } from "@/lib/dates";

describe("parseDateOnly / formatDateOnly", () => {
  it("round-trips a calendar date as midnight UTC", () => {
    const d = parseDateOnly("2027-01-05");
    expect(d.toISOString()).toBe("2027-01-05T00:00:00.000Z");
    expect(formatDateOnly(d)).toBe("2027-01-05");
  });

  it.each(["2027-02-30", "2027-13-01", "27-01-05", "2027/01/05", "", "2027-01-05T00:00:00Z"])(
    "rejects %j",
    (value) => {
      expect(() => parseDateOnly(value)).toThrow();
    },
  );

  it("accepts 29 February in a leap year only", () => {
    expect(formatDateOnly(parseDateOnly("2028-02-29"))).toBe("2028-02-29");
    expect(() => parseDateOnly("2027-02-29")).toThrow();
  });
});

describe("addDays", () => {
  it("crosses month and year boundaries", () => {
    expect(formatDateOnly(addDays(parseDateOnly("2026-12-28"), 14))).toBe("2027-01-11");
    expect(formatDateOnly(addDays(parseDateOnly("2027-02-20"), 10))).toBe("2027-03-02");
  });

  it("handles zero and negative offsets", () => {
    expect(formatDateOnly(addDays(parseDateOnly("2027-01-05"), 0))).toBe("2027-01-05");
    expect(formatDateOnly(addDays(parseDateOnly("2027-01-05"), -5))).toBe("2026-12-31");
  });

  it("does not mutate its input", () => {
    const d = parseDateOnly("2027-01-05");
    addDays(d, 3);
    expect(formatDateOnly(d)).toBe("2027-01-05");
  });
});

describe("todayInJapan", () => {
  it("uses the Japan date, which is ahead of UTC late in the UTC day", () => {
    // 2027-01-05 20:00 UTC is already 2027-01-06 05:00 in Tokyo.
    expect(formatDateOnly(todayInJapan(new Date("2027-01-05T20:00:00Z")))).toBe("2027-01-06");
  });

  it("matches the UTC date early in the UTC day", () => {
    // 2027-01-05 10:00 UTC is 19:00 the same day in Tokyo.
    expect(formatDateOnly(todayInJapan(new Date("2027-01-05T10:00:00Z")))).toBe("2027-01-05");
  });
});
