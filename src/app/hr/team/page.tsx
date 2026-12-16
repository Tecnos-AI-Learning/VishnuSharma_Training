import { connection } from "next/server";
import { Suspense } from "react";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { listHrTeam } from "@/lib/hr-team";
import { formatJst } from "@/lib/inbox";
import { signInStatus } from "@/lib/sessions";
import { AddHrForm } from "@/components/add-hr-form";
import { SignInLinkPanel } from "@/components/sign-in-link";
import { TableSkeleton } from "@/components/ui";
import { addHrMemberAction, createHrSignInLinkAction } from "./actions";

export default function TeamPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">HR team</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-600">
          Everyone here can sign in to the HR pages. Each hire has one of you as their HR contact, chosen when the hire
          is added. Hires pick who to write to from this list, and each of you sees only the questions sent to you.
        </p>
      </div>

      <section className="rounded-lg border border-zinc-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-semibold">Add a colleague</h2>
        <AddHrForm action={addHrMemberAction} />
      </section>

      <Suspense fallback={<TableSkeleton rows={3} />}>
        <TeamList />
      </Suspense>
    </div>
  );
}

async function TeamList() {
  await connection();
  const me = await requireHr();
  const db = getDb();
  const team = await listHrTeam(db);
  const statuses = await Promise.all(team.map((p) => (p.hasPassword ? null : signInStatus(db, p.id))));

  return (
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white" data-testid="hr-team">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
          <tr>
            <th className="px-4 py-2">Name</th>
            <th className="px-4 py-2">Email</th>
            <th className="px-4 py-2">Active hires</th>
            <th className="px-4 py-2">Open questions</th>
            <th className="px-4 py-2">Sign-in</th>
          </tr>
        </thead>
        <tbody>
          {team.map((p, i) => (
            <tr key={p.id} className="border-b border-zinc-100 align-top last:border-0" data-testid="hr-team-row">
              <td className="px-4 py-3 font-medium">
                {p.name}
                {p.id === me.id && <span className="ml-2 text-xs font-normal text-zinc-500">(you)</span>}
              </td>
              <td className="px-4 py-3 text-zinc-700">{p.email}</td>
              <td className="px-4 py-3">{p.activeHires}</td>
              <td className="px-4 py-3">{p.openQuestions}</td>
              <td className="px-4 py-3">
                {p.hasPassword ? (
                  <span className="text-zinc-600">Can sign in · added {formatJst(p.createdAt).slice(0, 10)}</span>
                ) : (
                  <SignInLinkPanel
                    action={createHrSignInLinkAction.bind(null, p.id)}
                    hasPassword={false}
                    pendingLinkExpiresAt={statuses[i]?.pendingLinkExpiresAt?.toISOString() ?? null}
                    disabled={false}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
