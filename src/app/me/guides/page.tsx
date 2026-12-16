import Link from "next/link";
import { Suspense } from "react";
import { requireEmployee } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { GUIDE_CATEGORY_LABEL, listGuides, pick } from "@/lib/portal";
import { portalText } from "@/lib/portal-text";
import { TableSkeleton } from "@/components/ui";

export default function GuidesPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <Guides />
    </Suspense>
  );
}

async function Guides() {
  const me = await requireEmployee();
  const t = portalText(me.locale);
  const groups = await listGuides(getDb());
  return (
    <div className="space-y-8" lang={me.locale}>
      <div>
        <h1 className="text-2xl font-semibold">{t.guidesTitle}</h1>
        <p className="mt-1 text-sm text-zinc-600">{t.guidesIntro}</p>
      </div>
      {groups.map(({ category, guides }) => (
        <section key={category} className="space-y-3">
          <h2 className="text-lg font-semibold">{GUIDE_CATEGORY_LABEL[category][me.locale]}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {guides.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/me/guides/${g.slug}`}
                  className="block h-full rounded-lg border border-zinc-200 bg-white p-4 text-sm font-medium text-sky-800 hover:border-sky-300 hover:bg-sky-50"
                >
                  {pick(g, "title", me.locale)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
