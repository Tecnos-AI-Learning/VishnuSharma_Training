import Link from "next/link";
import { Suspense } from "react";
import { requireEmployee } from "@/lib/auth";
import { portalText } from "@/lib/portal-text";
import { setMyLanguageAction } from "./actions";
import { signOutAction } from "@/app/(auth)/actions";
import { ProfileMenu } from "@/components/profile-menu";

export default function PortalLayout({ children }: LayoutProps<"/me">) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white">
        <Suspense fallback={<div className="h-14" />}>
          <PortalHeader />
        </Suspense>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8">{children}</main>
    </div>
  );
}

async function PortalHeader() {
  const me = await requireEmployee();
  const t = portalText(me.locale);
  return (
    <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3" lang={me.locale}>
      <Link href="/me" className="font-semibold text-sky-800">
        {t.appName}
      </Link>
      <nav className="flex gap-4 text-sm">
        <Link href="/me" className="text-zinc-700 hover:text-sky-800">
          {t.navChecklist}
        </Link>
        <Link href="/me/guides" className="text-zinc-700 hover:text-sky-800">
          {t.navGuides}
        </Link>
        <Link href="/me/chat" className="font-medium text-sky-800 hover:text-sky-900">
          {t.navChat}
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-3 text-sm">
        <div className="flex overflow-hidden rounded-md border border-zinc-300" role="group" aria-label={t.language}>
          {(["en", "ja"] as const).map((l) => (
            <form key={l} action={setMyLanguageAction.bind(null, l)}>
              <button
                type="submit"
                aria-pressed={me.locale === l}
                className={`px-2.5 py-1 text-xs ${me.locale === l ? "bg-sky-700 text-white" : "bg-white hover:bg-zinc-50"}`}
              >
                {l === "en" ? "English" : "日本語"}
              </button>
            </form>
          ))}
        </div>
        <ProfileMenu
          name={me.name}
          email={me.email}
          roleLabel={t.roleEmployee}
          menuLabel={t.profile}
          signOutLabel={t.signOut}
          signOut={signOutAction}
        />
      </div>
    </div>
  );
}
