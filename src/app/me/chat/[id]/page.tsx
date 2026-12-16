import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireEmployee } from "@/lib/auth";
import { getConversation, listConversations } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { hrChoicesForHire } from "@/lib/hr-team";
import { ChatView } from "@/components/chat-view";
import { TableSkeleton } from "@/components/ui";

export default function ChatPage({ params }: PageProps<"/me/chat/[id]">) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <Chat params={params} />
    </Suspense>
  );
}

async function Chat({ params }: { params: PageProps<"/me/chat/[id]">["params"] }) {
  const me = await requireEmployee();
  const { id } = await params;
  const db = getDb();
  // getConversation returns null for someone else's conversation, so it looks the same as a missing one.
  const [conversation, conversations, hr] = await Promise.all([
    getConversation(db, me.employeeId, id),
    listConversations(db, me.employeeId),
    hrChoicesForHire(db, me.employeeId),
  ]);
  if (!conversation) notFound();
  return <ChatView locale={me.locale} conversations={conversations} current={conversation} hr={hr} />;
}
