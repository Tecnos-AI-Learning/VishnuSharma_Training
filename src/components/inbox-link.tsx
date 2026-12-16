// HR nav link to the inbox, with the number of open questions. Shows the count only to HR.
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { countOpenEscalations } from "@/lib/inbox";

export function InboxLinkPlain() {
  return (
    <Link href="/hr/inbox" className="text-zinc-700 hover:text-sky-800">
      Questions for HR
    </Link>
  );
}

export async function InboxLink() {
  const user = await getCurrentUser();
  if (user?.role !== "HR") return <InboxLinkPlain />;
  const open = await countOpenEscalations(getDb());
  return (
    <Link href="/hr/inbox" className="text-zinc-700 hover:text-sky-800">
      Questions for HR
      {open > 0 && (
        <span className="ml-1 rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-semibold text-white" data-testid="inbox-count">
          {open}
        </span>
      )}
    </Link>
  );
}
