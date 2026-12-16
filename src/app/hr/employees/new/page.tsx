import Link from "next/link";
import { EmployeeForm } from "@/components/employee-form";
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
        <EmployeeForm action={createEmployeeAction} submitLabel="Add hire and create checklist" />
      </div>
    </div>
  );
}
