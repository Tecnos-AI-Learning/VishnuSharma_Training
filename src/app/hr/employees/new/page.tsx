import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listHrPeople } from "@/lib/hr-team";
import { EmployeeForm } from "@/components/employee-form";
import { TableSkeleton } from "@/components/ui";
import { createEmployeeAction } from "../actions";

export default function NewEmployeePage() {
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/hr/employees" className="text-sm text-sky-800 hover:underline">
          ← Employees
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Add new hire</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Their onboarding checklist is created automatically from the active checklist templates.
        </p>
      </div>
      <div className="rounded-lg border border-zinc-200 bg-white p-6">
        <Suspense fallback={<TableSkeleton rows={6} />}>
          <NewEmployeeForm />
        </Suspense>
      </div>
    </div>
  );
}

async function NewEmployeeForm() {
  await connection();
  const me = await requireHr();
  const hrPeople = await listHrPeople(getDb());
  // The HR user adding the hire is the usual contact, so they start selected.
  return (
    <EmployeeForm
      action={createEmployeeAction}
      submitLabel="Add hire and create checklist"
      hrPeople={hrPeople}
      defaults={{ hrContactId: me.id }}
    />
  );
}
