// Signed-in user's name and a sign-out button, for the HR and employee headers. It also enforces
// the role for every page under the layout (pages that read data check again themselves).
import { requireEmployee, requireHr } from "@/lib/auth";
import { signOutAction } from "@/app/(auth)/actions";

export async function UserMenu({ role, signOutLabel = "Sign out" }: { role: "HR" | "EMPLOYEE"; signOutLabel?: string }) {
  const user = role === "HR" ? await requireHr() : await requireEmployee();
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-zinc-600">{user.name}</span>
      <form action={signOutAction}>
        <button type="submit" className="rounded-md border border-zinc-300 bg-white px-3 py-1 text-sm hover:bg-zinc-50">
          {signOutLabel}
        </button>
      </form>
    </div>
  );
}
