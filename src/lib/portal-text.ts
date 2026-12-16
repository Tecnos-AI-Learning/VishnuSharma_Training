// Interface text for the employee portal, in English and Japanese. (The app-wide EN/JA step will
// move this to next-intl; keep keys stable.)
import type { TaskStatus } from "@/generated/prisma/enums";
import type { Locale } from "@/lib/portal";

const en = {
  appName: "Onboarding Assistant",
  navChecklist: "My checklist",
  navGuides: "Guides",
  signOut: "Sign out",
  profile: "Profile",
  roleEmployee: "New hire",
  language: "Language",
  checklistTitle: "My onboarding checklist",
  checklistIntro: "Your tasks for settling in, in date order. Mark them as you go. HR can see your progress.",
  progress: (done: number, total: number) => `${done} of ${total} done`,
  overdueCount: (n: number) => `${n} overdue`,
  due: "Due",
  overdue: "Overdue",
  readGuide: "Read the guide",
  start: "Start",
  markDone: "Mark done",
  notStarted: "Not started",
  reopen: "Reopen",
  skippedNote: "Not needed (decided by HR)",
  completedOn: (d: string) => `Done on ${d}`,
  noTasks: "You have no tasks yet. HR will add them.",
  status: { TODO: "To do", IN_PROGRESS: "In progress", DONE: "Done", SKIPPED: "Not needed" } satisfies Record<TaskStatus, string>,
  guidesTitle: "Guides",
  guidesIntro: "Practical guides to procedures, work culture and daily life in Japan.",
  backToGuides: "← All guides",
  unreviewed:
    "HR has not reviewed this guide yet. Rules change; check with the office concerned or HR before relying on it.",
  notFound: "Page not found",
  navChat: "Ask the assistant",
  chatTitle: "Ask the assistant",
  chatIntro:
    "Ask about procedures, work culture or daily life in Japan, in English or Japanese. Answers come from the company's guides, with the passages they're based on.",
  newChat: "New conversation",
  pastChats: "Your conversations",
  noChats: "No conversations yet.",
  placeholder: "Type your question…",
  send: "Send",
  thinking: "The assistant is thinking… this usually takes 5–20 seconds.",
  you: "You",
  assistant: "Assistant",
  sources: "Sources",
  companyDocument: "Company document",
  openGuide: "Open guide",
  sentToHr: "This question was passed to HR. They will contact you.",
  disclaimer: "The assistant can make mistakes. For official decisions, check with HR or the office concerned.",
  suggestionsTitle: "You could ask:",
  suggestions: [
    "How do I register my address at the ward office?",
    "What should I bring to open a bank account?",
    "How does garbage separation work?",
    "What is hō-ren-sō?",
  ],
  errEmpty: "Type a question first.",
  errTooLong: "That question is too long. Please shorten it.",
  errRate: (minutes: number) => `You've asked a lot of questions in the last hour. Please try again in ${minutes} minutes.`,
  errUnavailable: "The assistant can't be reached right now. Please try again later, or ask HR.",
  errBusy: "The assistant has reached its usage limit for now. Please try again later, or ask HR.",
  errSlow: "The assistant took too long to answer. Please try again.",
  errFailed: "Something went wrong while answering. Please try again.",
  chatNotFound: "This conversation doesn't exist.",
} as const;

type Text = {
  [K in keyof typeof en]: (typeof en)[K] extends (...args: infer A) => string
    ? (...args: A) => string
    : (typeof en)[K] extends readonly string[]
      ? readonly string[]
      : (typeof en)[K] extends Record<string, string>
        ? Record<keyof (typeof en)[K], string>
        : string;
};

const ja: Text = {
  appName: "オンボーディング・アシスタント",
  navChecklist: "チェックリスト",
  navGuides: "ガイド",
  signOut: "ログアウト",
  profile: "プロフィール",
  roleEmployee: "新入社員",
  language: "言語",
  checklistTitle: "入社手続きチェックリスト",
  checklistIntro: "生活と仕事を始めるためのタスクです（期限順）。進んだら状況を更新してください。人事部も進捗を確認できます。",
  progress: (done, total) => `${total}件中${done}件完了`,
  overdueCount: (n) => `期限切れ${n}件`,
  due: "期限",
  overdue: "期限切れ",
  readGuide: "ガイドを読む",
  start: "開始",
  markDone: "完了にする",
  notStarted: "未着手に戻す",
  reopen: "未完了に戻す",
  skippedNote: "不要（人事部が判断）",
  completedOn: (d) => `${d} 完了`,
  noTasks: "タスクはまだありません。人事部が追加します。",
  status: { TODO: "未着手", IN_PROGRESS: "対応中", DONE: "完了", SKIPPED: "不要" },
  guidesTitle: "ガイド",
  guidesIntro: "日本での手続き、職場の文化、日常生活についての実用ガイドです。",
  backToGuides: "← ガイド一覧",
  unreviewed: "このガイドは人事部の確認前です。制度は変わることがあるため、担当窓口または人事部にも確認してください。",
  notFound: "ページが見つかりません",
  navChat: "アシスタントに質問",
  chatTitle: "アシスタントに質問",
  chatIntro: "日本での手続き、職場の文化、日常生活について、日本語または英語で質問できます。回答は会社のガイドに基づき、根拠となる箇所も表示されます。",
  newChat: "新しい会話",
  pastChats: "会話の履歴",
  noChats: "まだ会話はありません。",
  placeholder: "質問を入力してください…",
  send: "送信",
  thinking: "アシスタントが回答を作成しています…（通常5〜20秒）",
  you: "あなた",
  assistant: "アシスタント",
  sources: "出典",
  companyDocument: "社内文書",
  openGuide: "ガイドを開く",
  sentToHr: "この質問は人事部に引き継がれました。人事部から連絡があります。",
  disclaimer: "アシスタントは間違えることがあります。正式な判断は人事部または担当窓口に確認してください。",
  suggestionsTitle: "質問の例：",
  suggestions: ["区役所で住所の届出をするには？", "銀行口座の開設に必要なものは？", "ごみの分別はどうすればいいですか？", "報連相とは何ですか？"],
  errEmpty: "質問を入力してください。",
  errTooLong: "質問が長すぎます。短くしてください。",
  errRate: (minutes) => `この1時間に多くの質問がありました。${minutes}分後にもう一度お試しください。`,
  errUnavailable: "現在アシスタントに接続できません。しばらくしてからお試しいただくか、人事部にお問い合わせください。",
  errBusy: "アシスタントの利用上限に達しました。しばらくしてからお試しいただくか、人事部にお問い合わせください。",
  errSlow: "回答に時間がかかりすぎました。もう一度お試しください。",
  errFailed: "回答中に問題が発生しました。もう一度お試しください。",
  chatNotFound: "この会話は存在しません。",
};

export function portalText(locale: Locale): Text {
  return locale === "ja" ? ja : en;
}
