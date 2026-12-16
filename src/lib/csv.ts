// CSV writer for exports opened in Excel (including Japanese Excel).
// - UTF-8 with a byte-order mark, so Excel shows Japanese text correctly.
// - CRLF line endings; fields with commas, quotes, line breaks or edge spaces are quoted, quotes doubled.
// - Cells starting with = + - @ (or tab/CR) get a leading ' so Excel doesn't run them as formulas.

export type CsvValue = string | number | boolean | Date | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: CsvValue): string {
  let text: string;
  if (value === null || value === undefined) text = "";
  else if (value instanceof Date) text = value.toISOString().slice(0, 10);
  else if (typeof value === "boolean") text = value ? "yes" : "no";
  else text = String(value);

  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text) || text !== text.trim()) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: CsvValue[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
