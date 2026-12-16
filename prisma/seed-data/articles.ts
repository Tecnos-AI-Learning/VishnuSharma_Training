// Starter guide content. All articles start with reviewed = false: HR/legal must check them
// before real hires rely on them. Rules change; keep these practical and point to official sources.
//
// Admin procedure articles must have, in English: "## Steps", "## What to bring", "## Useful Japanese";
// and in Japanese: "## 手順", "## 必要なもの". tests/db/seed.test.ts enforces this.
import type { ArticleCategory } from "../../src/generated/prisma/enums";

export interface ArticleSeed {
  slug: string;
  category: ArticleCategory;
  titleEn: string;
  titleJa: string;
  bodyEn: string;
  bodyJa: string;
}

export const articles: ArticleSeed[] = [
  // ───────────────────────────── Admin procedures ─────────────────────────────
  {
    slug: "resident-registration",
    category: "ADMIN_PROCEDURE",
    titleEn: "Registering your address (resident registration)",
    titleJa: "住所の届出（転入届）",
    bodyEn: `Everyone living in Japan must register their address at the city or ward office (市区町村役場 / 区役所) **within 14 days of moving in**. Most other procedures (My Number, National Health Insurance, bank accounts, phone contracts) depend on it, so do this first.

## Steps
1. Find the office for the city or ward where you live (e.g. Shinjuku City Office for an address in Shinjuku-ku).
2. Fill in the moving-in notification form (転入届 *tennyū todoke*). Staff can help.
3. Hand over your residence card; staff write your address on the back of it.
4. Ask for a copy of your resident record (住民票 *jūminhyō*) if HR or your bank needs one.
5. Your My Number notification will be mailed to this address a few weeks later.

## What to bring
- Residence card (在留カード)
- Passport
- Family members' residence cards and passports, if they live with you
- For family members: birth or marriage certificates, with Japanese translations (ask the office in advance)

## Useful Japanese
- 「転入届を出したいです。」 *Tennyū todoke o dashitai desu.* — I'd like to register my move-in.
- 「住民票を一通お願いします。」 *Jūminhyō o ittsū onegai shimasu.* — One copy of my resident record, please.
- 「英語の書類はありますか？」 *Eigo no shorui wa arimasu ka?* — Do you have forms in English?

Late registration can lead to a fine and can cause problems with your residence status. If you later move within the same city it is a 転居届 (*tenkyo todoke*); moving to another city, file a 転出届 (*tenshutsu todoke*) at the old office first.`,
    bodyJa: `日本に住む人は、引っ越してから**14日以内**に、住んでいる市区町村の役所で住所を届け出る必要があります。マイナンバー、国民健康保険、銀行口座、携帯電話の契約などはこの届出が前提になるため、最初に行ってください。

## 手順
1. 住んでいる市区町村の役所（区役所・市役所）に行きます。
2. 転入届に記入します。分からない場合は窓口で手伝ってもらえます。
3. 在留カードを提出し、裏面に新しい住所を記入してもらいます。
4. 会社や銀行に必要な場合は、住民票の写しを請求します。
5. 数週間後、登録した住所にマイナンバーの通知が郵送されます。

## 必要なもの
- 在留カード
- パスポート
- 同居する家族の在留カードとパスポート
- 家族の場合：出生証明書・婚姻証明書とその日本語訳（事前に役所に確認してください）

届出が遅れると、過料や在留資格上の問題につながることがあります。`,
  },
  {
    slug: "my-number",
    category: "ADMIN_PROCEDURE",
    titleEn: "My Number (individual number)",
    titleJa: "マイナンバー（個人番号）",
    bodyEn: `My Number (マイナンバー) is a 12-digit number given to every registered resident of Japan. It is used for tax, social insurance and many government procedures. Your employer must collect it.

## Steps
1. Register your address first (see *Registering your address*).
2. A few weeks later, a notification letter (個人番号通知書) arrives by mail at that address. It shows your number.
3. Give your number to HR using the company's secure process. Do not send it by ordinary email or chat.
4. Optional but recommended: apply for a **My Number Card** (マイナンバーカード). It is a photo ID and also works as your health insurance card at clinics and pharmacies. Applying is free and takes about a month.

## What to bring
- The notification letter (個人番号通知書)
- Residence card
- To collect a My Number Card: the pickup notice sent to you, and your residence card

## Useful Japanese
- 「マイナンバーカードを申請したいです。」 *Mainanbā kādo o shinsei shitai desu.* — I'd like to apply for a My Number Card.
- 「通知書がまだ届いていません。」 *Tsūchisho ga mada todoite imasen.* — My notification letter hasn't arrived yet.

Keep your number private. Only give it to organisations that are legally allowed to ask for it, such as your employer, tax office or bank.`,
    bodyJa: `マイナンバーは、住民登録をしたすべての人に割り当てられる12桁の番号です。税金、社会保険、行政手続きに使われ、会社は従業員の番号を集める必要があります。

## 手順
1. まず住所の届出（転入届）をします。
2. 数週間後、登録した住所に「個人番号通知書」が郵送されます。
3. 会社の定められた安全な方法で人事に番号を提出します。通常のメールやチャットでは送らないでください。
4. 任意ですが、マイナンバーカードの申請をおすすめします。写真付き身分証明書になり、医療機関で健康保険証としても使えます。申請は無料で、約1か月かかります。

## 必要なもの
- 個人番号通知書
- 在留カード
- カード受け取り時：交付通知書と在留カード

番号は、会社・税務署・銀行など法律で認められた相手以外には教えないでください。`,
  },
  {
    slug: "health-insurance",
    category: "ADMIN_PROCEDURE",
    titleEn: "Health insurance",
    titleJa: "健康保険",
    bodyEn: `Everyone in Japan must have public health insurance. As a company employee you are normally enrolled in the company's **employee health insurance** (健康保険 / 社会保険 *shakai hoken*). The company handles enrolment; premiums are shared with the company and taken from your salary. You usually pay **30%** of medical costs at the counter.

## Steps
1. Give HR the documents they ask for in your first week (your My Number, and your pension details if you have them).
2. HR enrols you. You use your My Number Card as your insurance card at clinics, or a certificate (資格確認書) that the insurer sends if you don't have one.
3. To cover your spouse or children as dependents (被扶養者 *hifuyōsha*), give HR their details and proof of the relationship.
4. If you are *not* covered by company insurance (e.g. before your start date), join **National Health Insurance** (国民健康保険) at the ward office.

## What to bring
- My Number (for HR)
- For dependents: their residence cards, and birth or marriage certificates with Japanese translations
- For National Health Insurance: residence card and My Number, at the ward office

## Useful Japanese
- 「保険証の代わりにマイナンバーカードを使えますか？」 *Hokenshō no kawari ni mainanbā kādo o tsukaemasu ka?* — Can I use my My Number Card instead of an insurance card?
- 「家族を扶養に入れたいです。」 *Kazoku o fuyō ni iretai desu.* — I'd like to add my family as dependents.`,
    bodyJa: `日本ではすべての人が公的医療保険に加入する必要があります。会社員は通常、会社の健康保険（社会保険）に加入します。加入手続きは会社が行い、保険料は会社と折半で給与から天引きされます。医療機関での自己負担は通常3割です。

## 手順
1. 入社1週目に、人事から求められた書類（マイナンバー、年金の情報など）を提出します。
2. 人事が加入手続きをします。医療機関ではマイナンバーカードを保険証として使います。持っていない場合は保険者から届く「資格確認書」を使います。
3. 配偶者や子どもを被扶養者にする場合は、家族の情報と続柄を証明する書類を人事に提出します。
4. 会社の保険に入っていない期間（入社前など）は、役所で国民健康保険に加入します。

## 必要なもの
- マイナンバー（人事への提出用）
- 扶養家族：在留カード、出生証明書・婚姻証明書とその日本語訳
- 国民健康保険：在留カードとマイナンバー`,
  },
  {
    slug: "pension",
    category: "ADMIN_PROCEDURE",
    titleEn: "Pension",
    titleJa: "年金",
    bodyEn: `Company employees are enrolled in **Employees' Pension Insurance** (厚生年金保険 *kōsei nenkin*). Like health insurance, the company handles enrolment and the premium is shared and deducted from your salary.

## Steps
1. HR enrols you using your My Number. If you have lived in Japan before, tell HR your Basic Pension Number (基礎年金番号).
2. Check whether your home country has a **social security agreement** with Japan. If it does and you are on a short assignment, you may be able to stay in your home system; ask HR before your start date.
3. When you leave Japan, if you paid in for at least 6 months and can't receive a Japanese pension, you can apply for a **lump-sum withdrawal payment** (脱退一時金) within 2 years of leaving. Check the Japan Pension Service website for the current rules.

## What to bring
- My Number (for HR)
- Your pension handbook or Basic Pension Number, if you were in Japan before
- Your social security agreement certificate, if you have one

## Useful Japanese
- 「基礎年金番号を確認したいです。」 *Kiso nenkin bangō o kakunin shitai desu.* — I'd like to check my Basic Pension Number.
- 「脱退一時金について教えてください。」 *Dattai ichijikin ni tsuite oshiete kudasai.* — Please tell me about the lump-sum withdrawal payment.`,
    bodyJa: `会社員は厚生年金保険に加入します。健康保険と同じく手続きは会社が行い、保険料は会社と折半で給与から天引きされます。

## 手順
1. マイナンバーをもとに人事が加入手続きをします。以前日本に住んでいた場合は、基礎年金番号を人事に伝えてください。
2. 母国と日本の間に社会保障協定があるか確認してください。短期の派遣であれば母国の制度に加入し続けられる場合があります。入社前に人事に相談してください。
3. 日本を出国する際、6か月以上保険料を納付し年金の受給資格がない場合は、出国後2年以内に脱退一時金を請求できます。最新の制度は日本年金機構のウェブサイトで確認してください。

## 必要なもの
- マイナンバー（人事への提出用）
- 以前日本にいた場合：年金手帳または基礎年金番号がわかるもの
- 社会保障協定の適用証明書（ある場合）`,
  },
  {
    slug: "bank-account",
    category: "ADMIN_PROCEDURE",
    titleEn: "Opening a bank account",
    titleJa: "銀行口座の開設",
    bodyEn: `Your salary is paid into a Japanese bank account. Open one in your first weeks and give the details to HR.

## Steps
1. Register your address first: banks check the address on your residence card.
2. Choose a bank. Japan Post Bank (ゆうちょ銀行) has branches and ATMs everywhere and is commonly used by newcomers. Some banks limit services for people who have been in Japan less than 6 months; ask before you go.
3. Visit a branch, or apply online if the bank supports it. You may be asked for a Japanese phone number and your employer's details.
4. Your bankbook (通帳) or card arrives by mail.
5. Give HR the bank name, branch, account type and number for salary payment (給与振込口座).

## What to bring
- Residence card (with your address on the back)
- Passport
- A Japanese phone number
- Your seal (印鑑), if you have one; many banks accept a signature instead
- Your employer's name, address and phone number, or your employment contract

## Useful Japanese
- 「口座を開設したいです。」 *Kōza o kaisetsu shitai desu.* — I'd like to open an account.
- 「サインでも大丈夫ですか？」 *Sain demo daijōbu desu ka?* — Is a signature OK (instead of a seal)?
- 「給与振込に使います。」 *Kyūyo furikomi ni tsukaimasu.* — It's for my salary payments.`,
    bodyJa: `給与は日本の銀行口座に振り込まれます。入社後早めに口座を開設し、人事に口座情報を伝えてください。

## 手順
1. 先に住所の届出をします。銀行は在留カード裏面の住所を確認します。
2. 銀行を選びます。ゆうちょ銀行は店舗・ATMが全国にあり、来日直後の人もよく利用しています。来日から6か月未満の人にはサービスを制限する銀行もあるため、事前に確認してください。
3. 窓口で手続きするか、対応していればオンラインで申し込みます。日本の電話番号や勤務先の情報を求められることがあります。
4. 通帳またはキャッシュカードが郵送で届きます。
5. 銀行名・支店名・口座種別・口座番号を、給与振込口座として人事に提出します。

## 必要なもの
- 在留カード（裏面に住所が記載されたもの）
- パスポート
- 日本の電話番号
- 印鑑（ある場合。サインで可の銀行も多い）
- 勤務先の名称・住所・電話番号、または雇用契約書`,
  },
  {
    slug: "personal-seal",
    category: "ADMIN_PROCEDURE",
    titleEn: "Personal seal (inkan / hanko)",
    titleJa: "印鑑",
    bodyEn: `A personal seal (印鑑 *inkan*, or はんこ *hanko*) is a small stamp used instead of a signature on some documents. Many procedures now accept signatures, so you may not need one, but it can make banking and contracts easier.

## Steps
1. Decide whether you need one: ask HR and your bank. For everyday use an ordinary seal (認印 *mitomein*) is enough.
2. Have one made at a hanko shop. Foreign residents can use their name in katakana, kanji or Latin letters.
3. For important contracts (buying a car or property), you may need a **registered seal** (実印 *jitsuin*). Register it at the ward office (印鑑登録 *inkan tōroku*) and you will receive a registration card.

## What to bring
- For registration: the seal, your residence card

## Useful Japanese
- 「印鑑登録をしたいです。」 *Inkan tōroku o shitai desu.* — I'd like to register my seal.
- 「カタカナで作れますか？」 *Katakana de tsukuremasu ka?* — Can you make it in katakana?`,
    bodyJa: `印鑑（はんこ）は、書類にサインの代わりに押す小さな印章です。現在はサインで済む手続きも多いため必須ではありませんが、銀行や契約の手続きが楽になることがあります。

## 手順
1. 必要かどうかを人事や銀行に確認します。日常的な用途には認印で十分です。
2. はんこ店で作成します。外国人はカタカナ・漢字・アルファベットの名前で作れます。
3. 車や不動産の購入など重要な契約には実印が必要な場合があります。役所で印鑑登録をすると印鑑登録証が交付されます。

## 必要なもの
- 登録する場合：印鑑、在留カード`,
  },
  {
    slug: "phone-sim",
    category: "ADMIN_PROCEDURE",
    titleEn: "Getting a phone number",
    titleJa: "携帯電話の契約",
    bodyEn: `A Japanese phone number is needed for many things: banks, deliveries, apps that verify you by SMS, and your company's emergency contact list.

## Steps
1. Choose a plan. The big carriers have shops in every city; budget brands and online SIM providers (MVNOs) are cheaper and often offer English support. eSIM plans can be set up online.
2. Sign up in a shop or online. Monthly plans usually need a credit card or a Japanese bank account; prepaid data SIMs need less paperwork but often have no phone number.
3. Give your number to HR as soon as you have it.

## What to bring
- Residence card
- Credit card or Japanese bank account details (for monthly plans)
- Your phone, if you are bringing your own (check it works on Japanese networks)

## Useful Japanese
- 「SIMだけ契約したいです。」 *Shimu dake keiyaku shitai desu.* — I just want a SIM.
- 「英語のサポートはありますか？」 *Eigo no sapōto wa arimasu ka?* — Is there English support?`,
    bodyJa: `日本の電話番号は、銀行口座、配達、SMS認証が必要なアプリ、会社の緊急連絡先などで必要になります。

## 手順
1. プランを選びます。大手キャリアの店舗は各地にあり、格安SIM（MVNO）は料金が安く英語サポートがあることも多いです。eSIMはオンラインで設定できます。
2. 店舗またはオンラインで契約します。月額プランには通常クレジットカードか日本の銀行口座が必要です。
3. 番号が決まったら人事に伝えてください。

## 必要なもの
- 在留カード
- クレジットカードまたは日本の銀行口座（月額プランの場合）
- 自分の端末を使う場合はその端末（日本の回線で使えるか確認）`,
  },
  {
    slug: "commuter-pass",
    category: "ADMIN_PROCEDURE",
    titleEn: "Commuting allowance and commuter pass",
    titleJa: "通勤手当と定期券",
    bodyEn: `Most Japanese companies pay for your commute between home and the office (通勤手当 *tsūkin teate*). Follow **your company's policy**: it decides which route counts and how you are reimbursed.

## Steps
1. Tell HR your home station, office station and planned route. HR normally approves the cheapest reasonable route.
2. Buy a commuter pass (定期券 *teikiken*) for that route. You can load it onto an IC card (Suica, PASMO, ICOCA, etc.), buy it at a station ticket machine or office, or use a mobile IC card app.
3. Submit the receipt or proof of purchase to HR if your company asks for it.
4. If you move house or your route changes, tell HR: the allowance has to be updated.

## What to bring
- Your approved route
- An IC card or a phone with a mobile IC card app
- Payment for the pass (the allowance is usually paid back with your salary)

## Useful Japanese
- 「定期券を買いたいです。」 *Teikiken o kaitai desu.* — I'd like to buy a commuter pass.
- 「6か月定期でお願いします。」 *Rokkagetsu teiki de onegai shimasu.* — A 6-month pass, please.`,
    bodyJa: `多くの会社では、自宅と会社の間の交通費（通勤手当）を支給します。対象となる経路や精算方法は**会社の規程**に従ってください。

## 手順
1. 最寄り駅・会社の最寄り駅・通勤経路を人事に申請します。通常は最も合理的で安い経路が認められます。
2. 承認された経路の定期券を購入します。Suica・PASMO・ICOCAなどのICカード、駅の券売機や窓口、モバイルICカードのアプリで購入できます。
3. 会社の指示があれば、領収書や購入証明を人事に提出します。
4. 引っ越しや経路の変更があった場合は、人事に届け出てください。

## 必要なもの
- 承認された通勤経路
- ICカード、またはモバイルICカード対応のスマートフォン
- 購入代金（通常、手当は給与と一緒に支給されます）`,
  },
  {
    slug: "income-and-resident-tax",
    category: "ADMIN_PROCEDURE",
    titleEn: "Income tax, resident tax and the year-end adjustment",
    titleJa: "所得税・住民税・年末調整",
    bodyEn: `**Income tax** (所得税) is withheld from your salary every month. At the end of the year the company recalculates it in the **year-end adjustment** (年末調整 *nenmatsu chōsei*), so most employees don't need to file a tax return.

**Resident tax** (住民税 *jūminzei*) is charged by the city where you lived on **1 January**, based on the *previous* year's income. So it usually starts being deducted from your salary in June of your second year in Japan.

## Steps
1. When you join, fill in the withholding form for dependents (扶養控除等（異動）申告書) that HR gives you.
2. In November or December, submit the year-end adjustment forms HR sends you, with certificates for things like life insurance premiums.
3. In January you receive a withholding slip (源泉徴収票) showing your income and tax for the year. Keep it.
4. You may need to file your own tax return (確定申告, February–March) if, for example, you have side income or large medical costs. Ask HR if you're not sure.
5. Before leaving Japan, settle your resident tax or appoint a tax representative (納税管理人).

## What to bring
- The forms from HR
- Certificates of insurance premiums (they arrive by mail around October)
- Your My Number

## Useful Japanese
- 「年末調整の書類はいつまでに出せばいいですか？」 *Nenmatsu chōsei no shorui wa itsu made ni daseba ii desu ka?* — When is the deadline for the year-end adjustment forms?
- 「源泉徴収票をもらえますか？」 *Gensen chōshūhyō o moraemasu ka?* — Could I get my withholding slip?`,
    bodyJa: `所得税は毎月の給与から源泉徴収されます。年末に会社が年末調整で精算するため、多くの会社員は確定申告が不要です。

住民税は、**1月1日**に住んでいた市区町村が**前年**の所得をもとに課税します。そのため通常、来日2年目の6月から給与天引きが始まります。

## 手順
1. 入社時に、人事から渡される扶養控除等（異動）申告書に記入します。
2. 11〜12月に、人事から届く年末調整の書類を生命保険料控除証明書などと一緒に提出します。
3. 1月に源泉徴収票を受け取ります。大切に保管してください。
4. 副収入がある場合や医療費が多い場合などは、確定申告（2〜3月）が必要になることがあります。分からなければ人事に相談してください。
5. 日本を離れる前に、住民税を精算するか納税管理人を選任してください。

## 必要なもの
- 人事から渡される書類
- 保険料控除証明書（10月頃に郵送されます）
- マイナンバー`,
  },

  // ───────────────────────────── Workplace culture ─────────────────────────────
  {
    slug: "horenso",
    category: "WORKPLACE_CULTURE",
    titleEn: "Hō-ren-sō: report, inform, consult",
    titleJa: "報連相（ほうれんそう）",
    bodyEn: `*Hō-ren-sō* (報連相) is one of the first things Japanese new employees are taught. It sounds like the word for spinach, which makes it easy to remember.

- **報告 Hōkoku – report.** Tell your manager about progress and results without waiting to be asked, especially when something is finished or has gone wrong.
- **連絡 Renraku – inform.** Share facts that affect others: schedule changes, being late, being out of the office.
- **相談 Sōdan – consult.** Ask for advice *before* you decide, not after. Raising a problem early is seen as responsible, not weak.

**In practice**
- Bad news first and early. Hiding a problem is far worse than reporting it.
- If you will be late or absent, contact your manager before your start time.
- Short, frequent updates are better than one long report at the end.`,
    bodyJa: `報連相は、日本の新入社員が最初に教わる考え方の一つです。

- **報告**：進捗や結果を、聞かれる前に上司に伝えます。完了したときや問題が起きたときは特に大切です。
- **連絡**：予定の変更、遅刻、不在など、周りに影響する事実を共有します。
- **相談**：決める前に意見を求めます。早めに問題を相談することは責任ある行動とみなされます。

**実践のポイント**
- 悪い知らせほど早く伝えましょう。問題を隠すことは報告するよりずっと悪い結果になります。
- 遅刻や欠勤の場合は、始業前に上司に連絡します。
- 最後にまとめて報告するより、短くこまめに伝える方が好まれます。`,
  },
  {
    slug: "decision-making",
    category: "WORKPLACE_CULTURE",
    titleEn: "How decisions are made (nemawashi and ringi)",
    titleJa: "意思決定の進め方（根回しと稟議）",
    bodyEn: `Decisions in Japanese companies often feel slow to newcomers, but once made they are carried out quickly because everyone has already agreed.

- **根回し Nemawashi** – literally "digging around the roots". Before a meeting, talk to the people affected one by one, share your idea and listen to concerns. By the time of the meeting, the decision is mostly agreed.
- **稟議 Ringi** – a formal approval request (often a form or workflow in a system) that passes through several managers, each of whom approves it.

**Tips**
- Surprising people with a new proposal in a meeting can backfire. Share it beforehand.
- Ask your manager who should be consulted and in what order.
- Silence in a meeting does not always mean agreement. Follow up individually.`,
    bodyJa: `日本の会社の意思決定は時間がかかるように感じられることがありますが、決まった後は全員が合意しているため素早く実行されます。

- **根回し**：会議の前に関係者一人ひとりと話し、案を共有して懸念を聞いておくことです。会議の時点でほぼ合意ができています。
- **稟議**：複数の上長が順に承認する正式な決裁手続きです（書類やシステムのワークフローで行うことが多い）。

**ポイント**
- 会議でいきなり新しい提案をすると逆効果になることがあります。事前に共有しましょう。
- 誰に、どの順番で相談すべきか上司に確認しましょう。
- 会議での沈黙は必ずしも賛成ではありません。個別にフォローしましょう。`,
  },
  {
    slug: "meetings-and-email",
    category: "WORKPLACE_CULTURE",
    titleEn: "Meetings and business email",
    titleJa: "会議とビジネスメール",
    bodyEn: `**Meetings**
- Arrive a few minutes early; online, join on time with your camera ready if that is the team's norm.
- Seating can follow seniority: the seat farthest from the door is usually for the most senior guest.
- Take notes, and confirm action items and owners at the end.

**Email**
- Japanese business email follows a pattern: the recipient's company and name with 様 (*sama*), a short greeting such as 「お世話になっております。」, the message, then a closing such as 「よろしくお願いいたします。」 and your signature.
- One topic per email, with a clear subject line.
- Reply quickly, even if only to say you received it and when you will answer.
- Internal chat (Slack, Teams) is more casual, but stay polite with people outside your team.`,
    bodyJa: `**会議**
- 数分前に到着します。オンライン会議では時間通りに参加します。
- 席次がある場合、入口から最も遠い席（上座）は最も目上の人の席です。
- メモを取り、最後に担当者と期限を確認します。

**メール**
- 宛名（会社名・氏名＋様）、「お世話になっております。」などの挨拶、本文、「よろしくお願いいたします。」などの結び、署名の順に書きます。
- 1通につき1つの用件にし、件名を分かりやすくします。
- すぐに回答できない場合も、受け取った旨と回答予定を早めに返信します。
- 社内チャットはメールよりくだけた表現で構いませんが、他部署の人には丁寧に接しましょう。`,
  },
  {
    slug: "business-etiquette",
    category: "WORKPLACE_CULTURE",
    titleEn: "Everyday business etiquette",
    titleJa: "ビジネスマナーの基本",
    bodyEn: `- **Greetings.** Say おはようございます (*ohayō gozaimasu*) when you arrive and お先に失礼します (*osaki ni shitsurei shimasu*) when you leave before others. お疲れさまです (*otsukaresama desu*) works as a general greeting to colleagues.
- **Business cards (名刺 *meishi*).** Offer and receive them with both hands, read the card, and place it on the table during the meeting rather than putting it straight into a pocket.
- **Bowing.** A slight bow is enough for everyday greetings. Nobody expects perfection from newcomers.
- **Punctuality.** Being on time matters. If you'll be late, contact your manager before your start time.
- **Paid leave.** Request leave in advance through the company's system and tell your team.
- **After-work events (飲み会 *nomikai*).** Usually optional. You can join without drinking alcohol; saying you don't drink is fine.`,
    bodyJa: `- **挨拶**：出社時は「おはようございます」、先に帰るときは「お先に失礼します」と言います。同僚には「お疲れさまです」が幅広く使えます。
- **名刺交換**：両手で渡し、両手で受け取ります。受け取った名刺はすぐにしまわず、会議中は机の上に置きます。
- **お辞儀**：日常の挨拶では軽い会釈で十分です。
- **時間厳守**：遅れる場合は始業前に上司に連絡します。
- **有給休暇**：会社のシステムで事前に申請し、チームに共有します。
- **飲み会**：通常は任意参加です。お酒を飲まずに参加しても問題ありません。`,
  },

  // ───────────────────────────── Daily life ─────────────────────────────
  {
    slug: "garbage-separation",
    category: "DAILY_LIFE",
    titleEn: "Garbage separation",
    titleJa: "ごみの分別",
    bodyEn: `Garbage rules are set by each city or ward and are taken seriously. Ask your ward office or landlord for the local **garbage calendar** (many cities publish it in English or in an app).

**Common categories** (names and rules vary by city)
- **Burnable** (燃えるごみ / 可燃ごみ): food waste, paper scraps.
- **Non-burnable** (燃えないごみ / 不燃ごみ): small metal items, ceramics, glass.
- **Recyclables** (資源ごみ): PET bottles, cans, glass bottles, paper and cardboard, often on separate days.
- **Oversized garbage** (粗大ごみ): furniture and large items. Book a collection and buy a fee sticker; don't just leave them out.

**Tips**
- Put garbage out on the right day, at the collection point, by the set time (often by 8:00 a.m.).
- Some cities require designated bags sold in local shops.
- Rinse bottles and cans; remove labels and caps from PET bottles.`,
    bodyJa: `ごみの出し方は市区町村ごとに決められています。役所や大家さんから地域のごみカレンダーを入手しましょう（英語版やアプリがある自治体も多いです）。

**主な分類**（名称や規則は自治体により異なります）
- **燃えるごみ（可燃ごみ）**：生ごみ、紙くずなど
- **燃えないごみ（不燃ごみ）**：小さな金属製品、陶器、ガラスなど
- **資源ごみ**：ペットボトル、缶、びん、古紙・段ボールなど
- **粗大ごみ**：家具などの大きなもの。収集を予約し、処理券を購入してください。

**ポイント**
- 決められた日の決められた時間（朝8時までが多い）に、集積所へ出します。
- 指定のごみ袋が必要な自治体もあります。
- びんや缶はすすぎ、ペットボトルはラベルとキャップを外します。`,
  },
  {
    slug: "housing",
    category: "DAILY_LIFE",
    titleEn: "Renting a home",
    titleJa: "住まいを借りる",
    bodyEn: `**Initial costs** can be several months' rent. Typical items:
- Deposit (敷金 *shikikin*) – partly refundable when you leave, minus cleaning or repair costs.
- Key money (礼金 *reikin*) – a non-refundable gift to the landlord (not always charged).
- Agency fee (仲介手数料) – often up to one month's rent.
- Guarantor company fee (保証会社) – most landlords require one instead of a personal guarantor.
- Fire insurance and the first month's rent in advance.

**Tips**
- Ask HR whether the company offers housing support, a corporate lease or a partner agency.
- Read the contract for the notice period (often one month) and cleaning fees.
- After moving in, register your address within 14 days (see *Registering your address*).
- Set up electricity, gas, water and internet; gas usually needs a technician visit to turn on.`,
    bodyJa: `**初期費用**は家賃の数か月分になることがあります。主な費用：
- 敷金：退去時に清掃・修繕費を差し引いて一部返金されます。
- 礼金：大家さんへの返金されない謝礼（ない物件もあります）。
- 仲介手数料：家賃1か月分程度が多いです。
- 保証会社の利用料：多くの物件で保証人の代わりに必要です。
- 火災保険料、前家賃。

**ポイント**
- 会社に住宅補助や社宅、提携不動産会社があるか人事に確認しましょう。
- 契約書で解約予告期間（1か月前が多い）やクリーニング費用を確認しましょう。
- 入居後14日以内に住所の届出をします。
- 電気・ガス・水道・インターネットの手続きをします。ガスの開栓には立ち会いが必要なことが多いです。`,
  },
  {
    slug: "transport",
    category: "DAILY_LIFE",
    titleEn: "Getting around",
    titleJa: "交通機関の使い方",
    bodyEn: `- **IC cards** (Suica, PASMO, ICOCA and others) work on trains, subways and buses in most large cities, and in many shops. You can use one on your phone.
- **Train etiquette:** keep phone calls off the train, set your phone to silent mode, leave priority seats for those who need them, and line up at the marked spots on the platform.
- **Last trains** run around midnight in big cities; check before going out late.
- **Bicycles** must be registered for theft prevention (防犯登録) when you buy one. Traffic rules for cyclists are enforced, including fines for riding while using a phone.
- **Driving** requires a Japanese licence or a valid International Driving Permit (only for a limited period after arriving). Ask HR before driving for work.
- Journey planner apps show routes, fares and platform numbers in English.`,
    bodyJa: `- **ICカード**（Suica、PASMO、ICOCAなど）は多くの都市の電車・地下鉄・バスや店舗で使えます。スマートフォンでも利用できます。
- **電車のマナー**：車内での通話は控え、マナーモードにし、優先席は必要な人に譲り、ホームの乗車位置に並びます。
- **終電**：大都市では深夜0時頃です。遅くなるときは事前に確認しましょう。
- **自転車**：購入時に防犯登録が必要です。自転車の交通ルールも取り締まりの対象で、スマートフォンを使いながらの運転には罰則があります。
- **運転**：日本の運転免許、または有効な国際運転免許証（来日後一定期間のみ）が必要です。業務で運転する前に人事に確認してください。`,
  },
  {
    slug: "emergencies",
    category: "DAILY_LIFE",
    titleEn: "Emergencies and disasters",
    titleJa: "緊急時・災害への備え",
    bodyEn: `**Emergency numbers**
- **110** – Police
- **119** – Fire and ambulance (ambulances are free)
- **#7119** – Medical advice line in some areas (Tokyo, Osaka and others) when you're unsure whether to call an ambulance.

On the phone, say your address slowly. 「火事です」 (*kaji desu*) means "There's a fire"; 「救急車をお願いします」 (*kyūkyūsha o onegai shimasu*) means "An ambulance, please".

**Earthquakes and disasters**
- Find your nearest evacuation site (避難所) on your city's hazard map.
- Keep an emergency kit: water, food for a few days, a torch, a phone battery, medicine and copies of documents.
- During an earthquake, protect your head and get under a sturdy table. Don't run outside while things are shaking.
- Install a disaster alert app; the Japan Tourism Agency's *Safety tips* app gives alerts in English and other languages.
- Make sure HR and your manager have your current phone number for the company's safety check (安否確認).`,
    bodyJa: `**緊急電話番号**
- **110**：警察
- **119**：消防・救急（救急車は無料）
- **#7119**：救急安心センター（一部地域）。救急車を呼ぶべきか迷ったときの相談窓口です。

**地震・災害への備え**
- 自治体のハザードマップで最寄りの避難所を確認しましょう。
- 非常用持ち出し袋を用意しましょう（水、数日分の食料、懐中電灯、モバイルバッテリー、常備薬、書類のコピー）。
- 揺れている間は頭を守り、丈夫な机の下に入ります。慌てて外に飛び出さないでください。
- 災害情報アプリを入れておきましょう。観光庁の「Safety tips」は多言語で情報を配信しています。
- 会社の安否確認のため、人事と上司に最新の電話番号を伝えておきましょう。`,
  },
  {
    slug: "healthcare",
    category: "DAILY_LIFE",
    titleEn: "Seeing a doctor",
    titleJa: "病院・診療所のかかり方",
    bodyEn: `- **Start with a clinic** (クリニック / 医院). Large hospitals usually charge an extra fee if you come without a referral letter (紹介状 *shōkaijō*) from a clinic.
- **Bring** your My Number Card (or insurance eligibility certificate) every time, plus cash or a card for your share of the cost (usually 30%).
- **Prescriptions** are usually filled at a separate pharmacy (薬局 *yakkyoku*) near the clinic.
- **Finding English-speaking care:** prefectural medical information services and the AMDA International Medical Information Center can help you find clinics that speak your language.
- **Sick days:** tell your manager before your start time. Ask HR about sick leave and whether you need a doctor's note (診断書).
- **Mental health:** ask HR about the company's employee assistance or counselling services. Asking for support is confidential.`,
    bodyJa: `- **まずは診療所（クリニック・医院）へ**：紹介状なしで大病院を受診すると、追加の費用がかかることがあります。
- **持ち物**：毎回マイナンバーカード（または資格確認書）と、自己負担分（通常3割）の支払い手段を持参します。
- **処方薬**：通常、病院の近くの薬局で受け取ります。
- **外国語対応の医療機関**：都道府県の医療情報サービスやAMDA国際医療情報センターで、対応言語のある医療機関を探せます。
- **病気で休む場合**：始業前に上司に連絡します。病気休暇や診断書の要否は人事に確認してください。
- **メンタルヘルス**：会社の相談窓口やカウンセリングについて人事に相談できます。相談内容は守秘されます。`,
  },
];
