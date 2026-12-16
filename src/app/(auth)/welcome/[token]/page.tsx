import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDb } from "@/lib/db";
import { MIN_PASSWORD_LENGTH } from "@/lib/passwords";
import { peekSetupToken } from "@/lib/sessions";
import { SetPasswordForm } from "@/components/auth-forms";
import { setPasswordAction } from "../../actions";

export default function WelcomePage({ params }: PageProps<"/welcome/[token]">) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <Welcome params={params} />
    </Suspense>
  );
}

async function Welcome({ params }: { params: PageProps<"/welcome/[token]">["params"] }) {
  await connection();
  const { token } = await params;
  const who = await peekSetupToken(getDb(), token);
  if (!who) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">This link can&apos;t be used</h1>
        <p className="text-sm text-zinc-600">
          It is invalid, has expired, or was already used. Ask HR for a new sign-in link.
        </p>
        <Link href="/login" className="text-sm text-sky-800 hover:underline">
          Go to sign in
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Welcome, {who.name}</h1>
        <p className="mt-1 text-sm text-zinc-600">
          {who.hasPassword ? "Choose a new password" : "Choose a password"} for <strong>{who.email}</strong>. This link
          works once.
        </p>
      </div>
      <SetPasswordForm action={setPasswordAction.bind(null, token)} email={who.email} minLength={MIN_PASSWORD_LENGTH} />
    </div>
  );
}
