import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { SignInForm } from "@/components/auth-forms";
import { signInAction } from "../actions";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Sign in</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
      <p className="text-xs text-zinc-500">
        First time here? Use the sign-in link HR sent you to choose a password. Forgot your password? Ask HR for a new
        link.
      </p>
    </div>
  );
}

async function LoginForm({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user));
  const { next } = await searchParams;
  return <SignInForm action={signInAction} next={typeof next === "string" ? next : undefined} />;
}
