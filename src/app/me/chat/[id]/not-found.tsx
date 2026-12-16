import Link from "next/link";

export default function ChatNotFound() {
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Conversation not found / 会話が見つかりません</h1>
      <Link href="/me/chat" className="text-sm text-sky-800 hover:underline">
        ← Ask for Assistance / アシスタントに質問
      </Link>
    </div>
  );
}
