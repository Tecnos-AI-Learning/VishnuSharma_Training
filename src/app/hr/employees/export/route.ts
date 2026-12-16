// GET /hr/employees/export?status=&overdue=&q= → CSV of the hires matching the same filters as the list.
import { requireHr } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { formatDateOnly, todayInJapan } from "@/lib/dates";
import { getDb } from "@/lib/db";
import { CSV_HEADERS, employeeCsvRows, listEmployees, parseListFilters } from "@/lib/employees";

export async function GET(request: Request) {
  await requireHr();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const today = todayInJapan();
  const rows = await listEmployees(getDb(), parseListFilters(params), today);
  const csv = toCsv(CSV_HEADERS, employeeCsvRows(rows));
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="employees-${formatDateOnly(today)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
