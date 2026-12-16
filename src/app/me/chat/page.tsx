import { Suspense } from "react";
import { requireEmployee } from "@/lib/auth";
import { listConversations } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { ChatView } from "@/components/chat-view";
import { TableSkeleton } from "@/components/ui";

export default function NewChatPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={4} />}>
      <NewChat />
    </Suspense>
  );
}

async function NewChat() {
  const me = await requireEmployee();
  const conversations = await listConversations(getDb(), me.employeeId);
  return <ChatView locale={me.locale} conversations={conversations} current={null} />;
}
