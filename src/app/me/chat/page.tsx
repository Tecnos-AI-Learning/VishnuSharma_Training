import { Suspense } from "react";
import { requireEmployee } from "@/lib/auth";
import { listConversations } from "@/lib/chat";
import { getDb } from "@/lib/db";
import { hrChoicesForHire } from "@/lib/hr-team";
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
  const [conversations, hr] = await Promise.all([listConversations(getDb(), me.employeeId), hrChoicesForHire(getDb(), me.employeeId)]);
  return <ChatView locale={me.locale} conversations={conversations} current={null} hr={hr} />;
}
