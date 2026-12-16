// Default onboarding checklist. HR can edit these in the app later. `articleSlug` links a task to
// its guide article. Offsets are in calendar days from the start date, or from the move-in date.
import type { OffsetBase, TaskCategory } from "../../src/generated/prisma/enums";

export interface TemplateSeed {
  key: string;
  titleEn: string;
  titleJa: string;
  descriptionEn: string;
  descriptionJa: string;
  category: TaskCategory;
  offsetDays: number;
  offsetFrom: OffsetBase;
  requiresDependents?: boolean;
  articleSlug?: string;
}

export const templates: TemplateSeed[] = [
  {
    key: "it-account-setup",
    titleEn: "Set up your laptop and company accounts",
    titleJa: "PCと社内アカウントの設定",
    descriptionEn: "Collect your laptop, sign in to email and chat, and set up multi-factor authentication.",
    descriptionJa: "PCを受け取り、メールとチャットにログインし、多要素認証を設定します。",
    category: "COMPANY",
    offsetDays: 0,
    offsetFrom: "START_DATE",
  },
  {
    key: "employment-forms",
    titleEn: "Sign your employment contract and tax withholding form",
    titleJa: "雇用契約書と扶養控除等申告書の提出",
    descriptionEn: "Return the signed contract and the withholding form for dependents (扶養控除等申告書) to HR.",
    descriptionJa: "署名した雇用契約書と扶養控除等（異動）申告書を人事に提出します。",
    category: "COMPANY",
    offsetDays: 0,
    offsetFrom: "START_DATE",
    articleSlug: "income-and-resident-tax",
  },
  {
    key: "emergency-contact",
    titleEn: "Give HR your phone number and emergency contact",
    titleJa: "電話番号と緊急連絡先の登録",
    descriptionEn: "Needed for the company's safety check (安否確認) after earthquakes and other emergencies.",
    descriptionJa: "地震などの緊急時に会社が行う安否確認に必要です。",
    category: "COMPANY",
    offsetDays: 3,
    offsetFrom: "START_DATE",
    articleSlug: "emergencies",
  },
  {
    key: "commuting-route",
    titleEn: "Submit your commuting route",
    titleJa: "通勤経路の申請",
    descriptionEn: "Tell HR your home station and route so your commuting allowance can be set up.",
    descriptionJa: "通勤手当の設定のため、最寄り駅と通勤経路を人事に申請します。",
    category: "COMPANY",
    offsetDays: 3,
    offsetFrom: "START_DATE",
    articleSlug: "commuter-pass",
  },
  {
    key: "health-insurance-pension",
    titleEn: "Give HR your documents for health insurance and pension",
    titleJa: "健康保険・厚生年金の加入書類の提出",
    descriptionEn: "HR enrols you in employee health insurance and Employees' Pension Insurance.",
    descriptionJa: "人事が健康保険と厚生年金保険の加入手続きを行います。",
    category: "ADMIN",
    offsetDays: 5,
    offsetFrom: "START_DATE",
    articleSlug: "health-insurance",
  },
  {
    key: "phone-number",
    titleEn: "Get a Japanese phone number",
    titleJa: "携帯電話の契約",
    descriptionEn: "Needed for banking, deliveries and the company's emergency contact list.",
    descriptionJa: "銀行口座、配達、会社の緊急連絡網に必要です。",
    category: "LIFE",
    offsetDays: 7,
    offsetFrom: "START_DATE",
    articleSlug: "phone-sim",
  },
  {
    key: "workplace-culture",
    titleEn: "Read: how work gets done here",
    titleJa: "職場の進め方を知る",
    descriptionEn: "A short read on hō-ren-sō, decision-making and everyday etiquette.",
    descriptionJa: "報連相、意思決定の進め方、ビジネスマナーについての短い記事です。",
    category: "COMPANY",
    offsetDays: 7,
    offsetFrom: "START_DATE",
    articleSlug: "horenso",
  },
  {
    key: "resident-registration",
    titleEn: "Register your address at the ward office",
    titleJa: "役所で住所の届出（転入届）",
    descriptionEn: "Required by law within 14 days of moving in. Bring your residence card and passport.",
    descriptionJa: "引っ越してから14日以内に届け出る必要があります。在留カードとパスポートを持参してください。",
    category: "ADMIN",
    offsetDays: 14,
    offsetFrom: "MOVE_IN_DATE",
    articleSlug: "resident-registration",
  },
  {
    key: "dependents-insurance",
    titleEn: "Add your family to your health insurance",
    titleJa: "家族の健康保険の扶養手続き",
    descriptionEn: "Give HR your family members' details and proof of relationship so they are covered as dependents.",
    descriptionJa: "家族を被扶養者にするため、家族の情報と続柄を証明する書類を人事に提出します。",
    category: "ADMIN",
    offsetDays: 14,
    offsetFrom: "START_DATE",
    requiresDependents: true,
    articleSlug: "health-insurance",
  },
  {
    key: "bank-account",
    titleEn: "Open a bank account and give HR the details",
    titleJa: "銀行口座の開設と給与振込口座の届出",
    descriptionEn: "Your salary is paid into a Japanese bank account. Register your address first.",
    descriptionJa: "給与は日本の銀行口座に振り込まれます。先に住所の届出をしてください。",
    category: "LIFE",
    offsetDays: 21,
    offsetFrom: "START_DATE",
    articleSlug: "bank-account",
  },
  {
    key: "my-number",
    titleEn: "Give HR your My Number",
    titleJa: "マイナンバーの提出",
    descriptionEn: "The notification letter arrives by mail a few weeks after you register your address.",
    descriptionJa: "通知書は住所の届出から数週間後に郵送されます。",
    category: "ADMIN",
    offsetDays: 30,
    offsetFrom: "START_DATE",
    articleSlug: "my-number",
  },
  {
    key: "family-schooling",
    titleEn: "Look into school or daycare for your children",
    titleJa: "子どもの学校・保育園の情報収集",
    descriptionEn: "Applications go through your city or ward office; waiting lists are common, so start early.",
    descriptionJa: "申し込みは市区町村の役所で行います。待機が多いため早めに始めましょう。",
    category: "LIFE",
    offsetDays: 30,
    offsetFrom: "START_DATE",
    requiresDependents: true,
  },
];
