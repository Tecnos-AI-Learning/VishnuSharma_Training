import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireEmployee } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getGuide, GUIDE_CATEGORY_LABEL, pick } from "@/lib/portal";
import { portalText } from "@/lib/portal-text";
import { Markdown } from "@/components/markdown";
import { TableSkeleton } from "@/components/ui";

export default function GuidePage({ params }: PageProps<"/me/guides/[slug]">) {
  return (
    <Suspense fallback={<TableSkeleton rows={8} />}>
      <Guide params={params} />
    </Suspense>
  );
}

async function Guide({ params }: { params: PageProps<"/me/guides/[slug]">["params"] }) {
  const me = await requireEmployee();
  const t = portalText(me.locale);
  const { slug } = await params;
  const guide = await getGuide(getDb(), slug);
  if (!guide) notFound();

  return (
    <article className="space-y-6" lang={me.locale}>
      <Link href="/me/guides" className="text-sm text-sky-800 hover:underline">
        {t.backToGuides}
      </Link>
      <header>
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{GUIDE_CATEGORY_LABEL[guide.category][me.locale]}</p>
        <h1 className="mt-1 text-2xl font-semibold">{pick(guide, "title", me.locale)}</h1>
      </header>
      {!guide.reviewed && (
        <p role="note" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t.unreviewed}
        </p>
      )}
      <div className="rounded-lg border border-zinc-200 bg-white p-6">
        <Markdown source={pick(guide, "body", me.locale)} lang={me.locale} />
      </div>
    </article>
  );
}
