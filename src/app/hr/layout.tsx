import Link from "next/link";
import { Suspense } from "react";
import { InboxLink, InboxLinkPlain } from "@/components/inbox-link";
import { UserMenu } from "@/components/user-menu";

export default function HrLayout({ children }: LayoutProps<"/hr">) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3">
          <Link href="/hr/employees" className="font-semibold text-sky-800">
            Onboarding Assistant <span className="font-normal text-zinc-500">· HR</span>
          </Link>
          <nav className="flex gap-4 text-sm">
            <Link href="/hr/employees" className="text-zinc-700 hover:text-sky-800">
              Employees
            </Link>
            <Link href="/hr/templates" className="text-zinc-700 hover:text-sky-800">
              Checklist templates
            </Link>
            <Link href="/hr/documents" className="text-zinc-700 hover:text-sky-800">
              Documents
            </Link>
            <Link href="/hr/team" className="text-zinc-700 hover:text-sky-800">
              HR team
            </Link>
            <Suspense fallback={<InboxLinkPlain />}>
              <InboxLink />
            </Suspense>
          </nav>
          <div className="ml-auto">
            <Suspense fallback={null}>
              <UserMenu role="HR" />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
