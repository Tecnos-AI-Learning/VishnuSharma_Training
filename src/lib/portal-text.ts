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
} as const;

type Text = { [K in keyof typeof en]: (typeof en)[K] extends (...args: infer A) => string ? (...args: A) => string : (typeof en)[K] extends Record<string, string> ? Record<keyof (typeof en)[K], string> : string };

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
};

export function portalText(locale: Locale): Text {
  return locale === "ja" ? ja : en;
}
