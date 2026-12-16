import Link from "next/link";

export default function GuideNotFound() {
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Guide not found / ガイドが見つかりません</h1>
      <Link href="/me/guides" className="text-sm text-sky-800 hover:underline">
        ← Guides / ガイド
      </Link>
    </div>
  );
}
