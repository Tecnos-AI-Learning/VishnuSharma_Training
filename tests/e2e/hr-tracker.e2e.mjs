// End-to-end smoke test against a running `next start` on BASE. Submits real forms without JavaScript
// (progressive enhancement), the way a browser would before hydration.
import { makeDocx, makePdf } from "../helpers/fixtures.ts";
const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
let failures = 0;
const check = (ok, label, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!ok) failures++;
};
// One cookie jar per person; `as(jar)` switches who the following requests come from.
const jars = { hr: new Map(), employee: new Map(), anonymous: new Map() };
let jar = jars.anonymous;
const as = (name) => (jar = jars[name]);
async function get(path, opts = {}) {
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const res = await fetch(BASE + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
    ...opts,
    headers: { ...(opts.method === "POST" ? { Origin: BASE } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(opts.headers ?? {}) },
  });
  for (const c of res.headers.getSetCookie()) {
    const [pair, ...attrs] = c.split(";");
    const [k, ...v] = pair.split("=");
    const value = v.join("=");
    const expired = attrs.some((a) => /max-age=0\b/i.test(a.trim()) || (/^expires=/i.test(a.trim()) && new Date(a.trim().slice(8)) < new Date()));
    if (process.env.E2E_DEBUG) console.log(`  [cookie] ${opts.method ?? "GET"} ${path} → ${c.slice(0, 60)}`);
    if (!value || expired) jar.delete(k.trim());
    else jar.set(k.trim(), value);
  }
  return res;
}
const plain = (html) => html.replace(/<!-- -->/g, "");
/** A redirect made while the page was already streaming (inside Suspense) shows up as a meta refresh. */
const metaRedirect = (html) => /<meta[^>]+http-equiv="refresh"[^>]+url=([^"]+)"/.exec(html)?.[1];
const text = async (path) => plain(await (await get(path)).text());

/** Collects the named inputs of the Nth <form> in the HTML (hidden action fields included). */
function formInputs(html, which = 0) {
  const forms = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)];
  // `which` is a form index, or text that only the wanted form contains (pages also have a Sign out form).
  const index = typeof which === "string" ? forms.findIndex((f) => f[0].includes(which)) : which;
  const body = forms[index]?.[1] ?? "";
  const fields = {};
  for (const m of body.matchAll(/<input\b([^>]*)>/g)) {
    const attrs = m[1];
    const name = /name="([^"]*)"/.exec(attrs)?.[1];
    const type = /type="([^"]*)"/.exec(attrs)?.[1] ?? "text";
    if (!name) continue;
    if (type === "checkbox" && !/checked/.test(attrs)) continue;
    const value = /value="([^"]*)"/.exec(attrs)?.[1] ?? "";
    fields[name.replace(/&amp;/g, "&")] = value.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  }
  return { fields, count: forms.length };
}
function multipart(fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

// ---- Signing in ----
// 0. Signed out: everything private sends you to sign in.
let res = await get("/");
check([307, 308].includes(res.status) && res.headers.get("location")?.endsWith("/login"), "/ redirects to /login", `${res.status} ${res.headers.get("location")}`);
res = await get("/hr/employees?q=x");
check(res.status === 307 && res.headers.get("location")?.includes("/login?next=%2Fhr%2Femployees%3Fq%3Dx"), "signed-out /hr goes to /login and remembers the page", res.headers.get("location"));
res = await get("/me");
check(res.status === 307 && res.headers.get("location")?.endsWith("/login"), "signed-out /me goes to /login");
res = await get("/hr/employees/export", { headers: { Cookie: "oa_session=forged-token" } });
check(res.status === 307 && (res.headers.get("location") ?? "").includes("/login"), "a made-up session cookie gets no CSV", `${res.status} ${res.headers.get("location")}`);

// 1. HR sets a password from the link printed by `npm run auth:link`, and is signed in.
const hrLink = process.env.E2E_HR_LINK;
check(Boolean(hrLink), "test runner provided an HR sign-in link");
const hrPath = new URL(hrLink).pathname;
let html = await text(hrPath);
check(html.includes("Welcome, Demo HR Admin"), "sign-in link page greets the HR user");
const HR_PW = "hr test password 123";
res = await get(hrPath, { method: "POST", body: multipart({ ...formInputs(html).fields, password: "short", confirm: "short" }) });
check((await res.text()).includes("at least 10 characters"), "a too-short password is refused");
as("hr");
res = await get(hrPath, { method: "POST", body: multipart({ ...formInputs(html).fields, password: HR_PW, confirm: HR_PW }) });
check([303, 307].includes(res.status) && res.headers.get("location")?.endsWith("/hr/employees") && jars.hr.has("oa_session"), "setting the password signs HR in", `${res.status} ${res.headers.get("location")}`);
const cookieHeader = res.headers.getSetCookie().join(" ");
check(/HttpOnly/i.test(cookieHeader) && /SameSite=lax/i.test(cookieHeader), "session cookie is HttpOnly and SameSite=Lax");
as("anonymous");
html = await text(hrPath);
check(html.includes("can&#x27;t be used") || html.includes("can't be used"), "the link can't be used twice");

// 2. Sign in with the password (wrong one first).
html = await text("/login");
res = await get("/login", { method: "POST", body: multipart({ ...formInputs(html).fields, email: "hr@example.com", password: "wrong password!" }) });
check((await res.text()).includes("Email or password is incorrect"), "wrong password is refused with a generic message");
as("hr");
jars.hr.clear();
res = await get("/login", { method: "POST", body: multipart({ ...formInputs(html).fields, email: "HR@example.com", password: HR_PW, next: "/hr/templates" }) });
check([303, 307].includes(res.status) && res.headers.get("location")?.endsWith("/hr/templates"), "signing in returns HR to the page they asked for", res.headers.get("location"));
res = await get("/login", { method: "POST", body: multipart({ ...formInputs(html).fields, email: "hr@example.com", password: HR_PW, next: "//evil.example/x" }) });
check(res.headers.get("location")?.endsWith("/hr/employees"), "a ?next= pointing at another site is ignored", res.headers.get("location"));

// 2. List shows the demo hires.
html = await text("/hr/employees");
check(html.includes("Ana Souza") && html.includes("Minh Tran"), "list shows both demo hires");
check(
  /data-testid="profile-menu"/.test(html) && /data-testid="profile-email"[^>]*>hr@example\.com</.test(html) && html.includes("Demo HR Admin"),
  "header profile menu shows HR's name and email",
);
check(html.includes("Export CSV") && html.includes("Add new hire"), "list has export and add buttons");

// 3. Search and filters.
html = await text("/hr/employees?q=brazil");
check(html.includes("Ana Souza") && !html.includes("Minh Tran"), "search 'brazil' finds only Ana");
html = await text("/hr/employees?q=zzzz");
check(html.includes("No employees match"), "search with no match shows empty state");
html = await text("/hr/employees?overdue=1");
check(/name="overdue"[^>]*checked/.test(html), "overdue filter page loads with the filter ticked");

// 4. CSV export.
res = await get("/hr/employees/export?status=ALL");
const bytes = new Uint8Array(await res.arrayBuffer()); const csv = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
check(res.status === 200 && res.headers.get("content-type")?.startsWith("text/csv"), "export returns CSV", res.headers.get("content-type"));
check(/attachment; filename="employees-\d{4}-\d{2}-\d{2}\.csv"/.test(res.headers.get("content-disposition") ?? ""), "export is a download with a dated name");
check(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf && csv.includes("Name,Email,Nationality") && csv.includes("ana.souza@example.com"), "CSV has BOM, headers and data");

// 5. Detail page.
html = await text("/hr/employees");
const anaId = /href="\/hr\/employees\/([^"?/]+)"[^>]*>Ana Souza/.exec(html)?.[1];
check(Boolean(anaId), "list links to Ana's detail page", anaId);
html = await text(`/hr/employees/${anaId}`);
check(html.includes("Register your address at the ward office") && html.includes("Checklist"), "detail page shows the checklist");

// 6. Unknown employee.
res = await get("/hr/employees/does-not-exist");
html = plain(await res.text());
check(html.includes("Employee not found"), "unknown id shows 'Employee not found'", `HTTP ${res.status}`);

// 7. Create a hire through the real form (no JavaScript).
html = await text("/hr/employees/new");
const { fields: newFields } = formInputs(html, 'name="fullName"');
const actionKeys = Object.keys(newFields).filter((k) => k.startsWith("$ACTION"));
check(actionKeys.length > 0, "new-hire form has server action fields", actionKeys.join(","));
// The HR contact select starts on the HR user adding the hire.
const hrSelf = /name="hrContactId"[\s\S]*?<option[^>]*selected=""[^>]*value="([^"]+)"|name="hrContactId"[\s\S]*?<option[^>]*value="([^"]+)"[^>]*selected=""/.exec(html);
const hrSelfId = hrSelf?.[1] ?? hrSelf?.[2];
check(Boolean(hrSelfId) && html.includes("HR contact"), "new-hire form asks for an HR contact, preselecting you", hrSelfId);
const hire = {
  ...newFields,
  hrContactId: hrSelfId,
  fullName: "E2E Test Hire",
  email: "e2e.hire@example.com",
  nationality: "Philippines",
  department: "QA",
  startDate: "2027-04-01",
  moveInDate: "2027-03-25",
  visaType: "Engineer",
  prefecture: "Tokyo",
  municipality: "Minato-ku",
  preferredLanguage: "en",
  hasDependents: "on",
};
res = await get("/hr/employees/new", { method: "POST", body: multipart(hire) });
const loc = res.headers.get("location") ?? "";
check([303, 307, 302].includes(res.status) && /\/hr\/employees\/[^/]+\?created=1/.test(loc), "submitting the form creates the hire and redirects", `${res.status} ${loc}`);
const newId = /\/hr\/employees\/([^/?]+)/.exec(loc)?.[1];
html = await text(`/hr/employees/${newId}?created=1`);
check(html.includes("E2E Test Hire was added with 12 checklist tasks"), "new hire has 12 tasks (dependents included)");
check(html.includes("2027-04-08"), "resident registration due 14 days after move-in (2027-04-08)");

// 8. Validation errors come back without saving.
res = await get("/hr/employees/new", { method: "POST", body: multipart({ ...hire, email: "not-an-email", startDate: "2027-02-30" }) });
html = plain(await res.text());
check(res.status === 200 && html.includes("Enter a valid email address") && html.includes("valid date"), "invalid form shows field errors", `HTTP ${res.status}`);
res = await get("/hr/employees/new", { method: "POST", body: multipart({ ...hire, email: "no-contact@example.com", hrContactId: "" }) });
check(plain(await res.text()).includes("Choose the hire's HR contact"), "a hire without an HR contact is refused");
res = await get("/hr/employees/new", { method: "POST", body: multipart({ ...hire, email: "bad-contact@example.com", hrContactId: "not-an-hr-user" }) });
check(plain(await res.text()).includes("Choose an HR team member"), "an HR contact that isn't an HR user is refused");
res = await get("/hr/employees/new", { method: "POST", body: multipart({ ...hire, email: "not-an-email", startDate: "2027-02-30" }) });
html = plain(await res.text());
check(html.includes('value="E2E Test Hire"'), "form keeps what was typed after an error");

// 9. Duplicate email is refused.
res = await get("/hr/employees/new", { method: "POST", body: multipart(hire) });
html = plain(await res.text());
check(html.includes("already exists"), "duplicate email is refused with a message");

// 10. Archive the new hire via its detail-page button, then it disappears from the active list.
html = await text(`/hr/employees/${newId}`);
const archiveIdx = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].findIndex((m) => m[0].includes(">Archive<"));
const { fields: archiveFields } = formInputs(html, archiveIdx);
res = await get(`/hr/employees/${newId}`, { method: "POST", body: multipart(archiveFields) });
check(res.status < 400, "archive button submits", `HTTP ${res.status}`);
html = await text("/hr/employees");
check(!html.includes("E2E Test Hire"), "archived hire is hidden from the active list");
html = await text("/hr/employees?status=ARCHIVED");
check(html.includes("E2E Test Hire"), "archived hire appears under Archived");

// 11. Mark a task done via its button.
html = await text(`/hr/employees/${newId}`);
const doneIdx = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].findIndex((m) => m[0].includes(">Done<"));
res = await get(`/hr/employees/${newId}`, { method: "POST", body: multipart(formInputs(html, doneIdx).fields) });
html = await text(`/hr/employees/${newId}`);
check(/completed \d{4}-\d{2}-\d{2}/.test(html), "a task's Done button marks it completed");

// 12. A form posted from another website is rejected (CSRF protection).
html = await text("/hr/employees/new");
res = await get("/hr/employees/new", { method: "POST", body: multipart({ ...formInputs(html, 'name="fullName"').fields, ...hire, email: "csrf@example.com" }), headers: { Origin: "https://evil.example" } });
const after = await text("/hr/employees?status=ALL&q=csrf@example.com");
check(res.status >= 400 && after.includes("No employees match"), "cross-site form post is rejected and saves nothing", `HTTP ${res.status}`);

// ---- Checklist templates ----
const formsOf = (page) => [...page.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map((m) => m[0]);
/** Submits the button form on `path` whose HTML contains `marker` (first match after `after`, if given). */
async function clickForm(path, marker, after) {
  const page = await text(path);
  const start = after ? page.indexOf(after) : 0;
  const forms = formsOf(page.slice(start));
  const offset = formsOf(page.slice(0, start)).length;
  const idx = forms.findIndex((f) => f.includes(marker));
  if (idx < 0) return { status: 0 };
  return get(path, { method: "POST", body: multipart(formInputs(page, offset + idx).fields) });
}

// 13. Template list and nav.
html = await text("/hr/templates");
check(html.includes("Checklist templates") && html.includes("Register your address at the ward office"), "template list shows the seeded templates");
check(html.includes("14 days after move-in"), "template timing is described in words");
check(html.includes("Family only"), "family-only templates are labelled");

// 14. Add a template through the form.
html = await text("/hr/templates/new");
const tplFields = {
  ...formInputs(html, 'name="titleEn"').fields,
  titleEn: "E2E collect staff ID card",
  titleJa: "社員証を受け取る",
  descriptionEn: "Reception, 1F",
  descriptionJa: "1階受付",
  category: "COMPANY",
  offsetDays: "2",
  offsetFrom: "START_DATE",
  articleId: "",
  active: "on",
};
res = await get("/hr/templates/new", { method: "POST", body: multipart({ ...tplFields, offsetDays: "999", titleJa: "" }) });
html = plain(await res.text());
check(html.includes("Japanese title is required") && html.includes("between -60 and 365"), "invalid template shows field errors");
res = await get("/hr/templates/new", { method: "POST", body: multipart(tplFields) });
check([303, 307].includes(res.status) && (res.headers.get("location") ?? "").includes("/hr/templates?saved=created"), "adding a template redirects to the list", `${res.status} ${res.headers.get("location")}`);
html = await text("/hr/templates?saved=created");
check(html.includes("Template added.") && html.includes("E2E collect staff ID card") && html.includes("2 days after the start date"), "new template is listed");

// 15. Reorder: move it up one place in the Company group.
const companyOrder = (page) => {
  const section = page.slice(page.indexOf(">Company "));
  return [...section.matchAll(/href="\/hr\/templates\/[^"]+"[^>]*>([^<]+)</g)].map((m) => m[1]);
};
const orderBefore = companyOrder(await text("/hr/templates"));
res = await clickForm("/hr/templates", 'Move &quot;E2E collect staff ID card&quot; up');
const orderAfter = companyOrder(await text("/hr/templates"));
check(
  orderBefore.at(-1) === "E2E collect staff ID card" && orderAfter.at(-2) === "E2E collect staff ID card",
  "↑ moves the template up one place",
  `${orderBefore.slice(-2).join(" | ")} → ${orderAfter.slice(-2).join(" | ")}`,
);

// 16. A new hire gets the active template; after deactivating it, the next hire doesn't.
async function addHire(email) {
  const page = await text("/hr/employees/new");
  const r = await get("/hr/employees/new", {
    method: "POST",
    body: multipart({ ...formInputs(page, 'name="fullName"').fields, ...hire, fullName: email, email, hasDependents: "" }),
  });
  const id = /\/hr\/employees\/([^/?]+)/.exec(r.headers.get("location") ?? "")?.[1];
  return text(`/hr/employees/${id}`);
}
html = await addHire("tpl-on@example.com");
check(html.includes("E2E collect staff ID card"), "a new hire gets the new active template");
res = await clickForm("/hr/templates", ">Deactivate<", ">E2E collect staff ID card<");
html = await text("/hr/templates");
check(/>E2E collect staff ID card<[\s\S]*?>(Active|Inactive)</.exec(html)?.[1] === "Inactive", "deactivate marks the template inactive");
html = await addHire("tpl-off@example.com");
check(!html.includes("E2E collect staff ID card"), "a hire added after deactivation doesn't get it");

// 17. Edit page and unknown template.
const tplId = /href="\/hr\/templates\/([^"]+)"[^>]*>E2E collect staff ID card/.exec(await text("/hr/templates"))?.[1];
html = await text(`/hr/templates/${tplId}`);
check(html.includes("e2e-collect-staff-id-card") && html.includes('value="E2E collect staff ID card"'), "edit page shows the template and its fixed key");
html = await text("/hr/templates/does-not-exist");
check(html.includes("Checklist template not found"), "unknown template shows 'not found'");

// ---- Employee portal ----
// 18. HR creates a sign-in link for Ana on her page.
as("hr");
html = await text("/hr/employees?q=ana.souza");
const anaPage = `/hr/employees/${/href="\/hr\/employees\/([^"?/]+)"[^>]*>Ana Souza/.exec(html)?.[1]}`;
html = await text(anaPage);
check(html.includes("Hasn&#x27;t set a password yet") || html.includes("Hasn't set a password yet"), "HR sees that Ana has no password yet");
res = await clickForm(anaPage, ">Create sign-in link<");
html = plain(await res.text());
const anaLink = /data-testid="sign-in-link"[^>]*value="([^"]+)"|value="([^"]+)"[^>]*data-testid="sign-in-link"/.exec(html);
const anaUrl = anaLink?.[1] ?? anaLink?.[2];
check(Boolean(anaUrl?.includes("/welcome/")), "HR gets a one-time link to send", anaUrl?.replace(/welcome\/.+/, "welcome/…"));

// 19. Ana sets her password and lands on her checklist.
as("employee");
const anaPath = new URL(anaUrl).pathname;
html = await text(anaPath);
check(html.includes("Welcome, Ana Souza"), "Ana's link greets her by name");
const ANA_PW = "ana test password 456";
res = await get(anaPath, { method: "POST", body: multipart({ ...formInputs(html).fields, password: ANA_PW, confirm: ANA_PW }) });
check(res.headers.get("location")?.endsWith("/me"), "setting her password takes Ana to /me", res.headers.get("location"));
html = await text("/me");
check(html.includes("My onboarding checklist") && html.includes("Register your address at the ward office"), "Ana sees her own checklist");
check(!html.includes("Minh Tran") && !html.includes("Bring your family"), "Ana sees none of Minh's details or family tasks");
check(html.includes('href="/me/guides/resident-registration"'), "tasks link to their guide");
check(/data-testid="profile-email"[^>]*>ana\.souza@example\.com</.test(html) && html.includes("New hire"), "Ana's profile menu shows her email and role");

// 20. Ana can't reach HR pages or HR data.
html = await text("/hr/employees");
check(metaRedirect(html) === "/me" && !html.includes("Minh Tran"), "Ana is sent from /hr back to /me without seeing hires", metaRedirect(html));
res = await get("/hr/employees/export?status=ALL");
check(res.status === 307 && res.headers.get("location")?.endsWith("/me"), "Ana can't download the hires CSV", `${res.status} ${res.headers.get("location")}`);
as("hr");
const minhPage = await text("/hr/employees?q=minh");
const minhId = /href="\/hr\/employees\/([^"?/]+)"[^>]*>Minh Tran/.exec(minhPage)?.[1];
const archiveMinh = formInputs(await text(`/hr/employees/${minhId}`), formsOf(await text(`/hr/employees/${minhId}`)).findIndex((f) => f.includes(">Archive<"))).fields;
as("employee");
res = await get(`/hr/employees/${minhId}`, { method: "POST", body: multipart(archiveMinh) });
as("hr");
html = await text("/hr/employees?q=minh");
check(html.includes("Minh Tran"), "Ana posting HR's archive button for Minh changes nothing", `HTTP ${res.status}`);

// 21. Ana marks a task done; HR sees it.
as("employee");
res = await clickForm("/me", ">Mark done<");
html = await text("/me");
check(/Done on \d{4}-\d{2}-\d{2}/.test(html), "Ana marks a task done");
check(!html.includes(">Skip<"), "Ana has no Skip button (HR decides that)");
as("hr");
html = await text(anaPage);
check(/completed \d{4}-\d{2}-\d{2}/.test(html) && (html.includes("Has set a password") ), "HR sees Ana's progress and that she can sign in");

// 22. Language switch and guides.
as("employee");
res = await clickForm("/me", ">日本語<");
html = await text("/me");
check(html.includes("入社手続きチェックリスト") && html.includes("役所で住所の届出（転入届）"), "switching to 日本語 shows the checklist in Japanese", html.includes("入社") ? "" : "no Japanese heading");
html = await text("/me/guides");
check(html.includes("行政手続き") && html.includes("住所の届出（転入届）"), "guide list in Japanese");
html = await text("/me/guides/resident-registration");
check(html.includes("<h2") && html.includes("手順") && html.includes("<ol"), "guide body renders as headings and lists");
check(html.includes("人事部の確認前"), "unreviewed guides carry a warning");
html = await text("/me/guides/no-such-guide");
check(html.includes("ガイドが見つかりません"), "unknown guide shows not found");
res = await clickForm("/me", ">English<");

// ---- Assistant chat (the server uses the fake `claude` in "assistant" mode) ----
as("employee");
html = await text("/me");
check(html.includes('href="/me/chat"') && html.includes("Ask for Assistance"), "portal nav links to the assistant");
html = await text("/me/chat");
check(html.includes("You could ask:") && /name="question"/.test(html), "new chat shows suggestions and a question box");
const askOn = async (page, question) => {
  const form = formInputs(await text(page), 'name="question"').fields;
  return get(page, { method: "POST", body: multipart({ ...form, question }) });
};
res = await askOn("/me/chat", "   ");
check(plain(await res.text()).includes("Type a question first."), "an empty question is refused");
res = await askOn("/me/chat", "Where do I register my address after moving in?");
const chatPath = new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname;
check([303, 307].includes(res.status) && /^\/me\/chat\/[^/]+$/.test(chatPath), "asking starts a conversation and opens it", `${res.status} ${chatPath}`);
html = await text(chatPath);
check(html.includes("Where do I register my address after moving in?") && /data-testid="assistant-message"/.test(html), "the question and the answer are shown");
check(html.includes("<blockquote") && html.includes('href="/me/guides/resident-registration"'), "the answer quotes the guide and links to it");
check(html.includes("<strong>Short answer:</strong>") && html.includes("<li>Step one</li>"), "the answer's formatting is rendered");
res = await askOn(chatPath, "What should I bring?");
html = await text(chatPath);
check((html.match(/data-testid="assistant-message"/g) ?? []).length === 2, "a follow-up continues the same conversation", `HTTP ${res.status}`);
res = await askOn("/me/chat", "Can I change my visa to a different type?");
const visaChat = new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname;
html = await text(visaChat);
check(html.includes("This question was passed to HR"), "a visa question is passed to HR, and the hire is told");
html = await text("/me/chat");
check(html.includes("Where do I register my address") && html.includes("Can I change my visa"), "past conversations are listed");
html = await text("/me/chat/not-a-real-conversation");
check(html.includes("Conversation not found"), "an unknown conversation shows not found");
as("hr");
html = await text(anaPage);
check(html.includes("Their questions for you") && html.includes("HR contact:") && html.includes("Visa / residence") && html.includes("Can I change my visa to a different type?"), "HR sees the escalated question on Ana's page");

// ---- HR inbox: HR replies, the hire sees it ----
check(/data-testid="inbox-count"[^>]*>1</.test(html), "the HR nav shows 1 open question");
html = await text("/hr/inbox");
const inboxId = /href="\/hr\/inbox\/([^"?/]+)"/.exec(html)?.[1];
check(Boolean(inboxId) && html.includes("Ana Souza") && html.includes("Can I change my visa to a different type?"), "the inbox lists Ana's question", inboxId);
const inboxPath = `/hr/inbox/${inboxId}`;
html = await text(inboxPath);
check(html.includes("Assistant&#x27;s summary for HR") || html.includes("Assistant's summary for HR"), "the question page shows the assistant's summary");
check(/data-testid="hr-transcript"[\s\S]*Can I change my visa[\s\S]*passed your question to HR/.test(html), "it shows the whole conversation");
const replyOn = async (intent, reply) => {
  const fields = formInputs(await text(inboxPath), 'data-testid="reply-form"').fields;
  return get(inboxPath, { method: "POST", body: multipart({ ...fields, reply, intent }) });
};
res = await replyOn("send", "   ");
check(plain(await res.text()).includes("Write a reply first."), "an empty reply is refused");
const replyFields = formInputs(await text(inboxPath), 'data-testid="reply-form"').fields;
as("employee");
html = await text("/hr/inbox");
check(metaRedirect(html) === "/me", "Ana can't open the inbox", metaRedirect(html));
res = await get(inboxPath, { method: "POST", body: multipart({ ...replyFields, reply: "Forged reply from Ana", intent: "close" }) });
as("hr");
html = await text(inboxPath);
check(!html.includes("Forged reply from Ana") && html.includes(">Open<"), "Ana posting HR's reply form changes nothing", `HTTP ${res.status}`);
const HR_REPLY = "Hi Ana, a visa change needs an application at immigration. Let's meet on Monday at 10:00 to go through it.";
res = await replyOn("send", HR_REPLY);
check((res.headers.get("location") ?? "").includes("saved=replied"), "HR sends a reply and keeps the question open", res.headers.get("location"));
html = await text(inboxPath);
check(html.includes(HR_REPLY) && html.includes(">Open<"), "the reply shows in the conversation; still open");
as("employee");
html = await text(visaChat);
check(/data-testid="hr-message"[\s\S]*Reply from HR · [^<]+<[\s\S]*Monday at 10:00/.test(html), "Ana sees HR's reply in her chat, with the HR person's name");
check(/data-testid="hr-replied"/.test(html), "the chat sidebar flags the conversation HR replied to");
html = await text("/me");
check(/data-testid="hr-replies"[\s\S]*HR has replied to your question/.test(html) && html.includes(`href="${visaChat}"`), "Ana's home page tells her HR replied and links to it");
as("hr");
res = await replyOn("close", "Also: bring your residence card.");
check((res.headers.get("location") ?? "").includes("saved=replied-closed"), "Send and close works", res.headers.get("location"));
html = await text("/hr/inbox");
check(!html.includes(inboxPath) && html.includes("No open questions") && !/data-testid="inbox-count"/.test(html), "the closed question leaves the Open list and the nav count");
html = await text("/hr/inbox?status=CLOSED");
check(html.includes(inboxPath) && html.includes("Replied"), "it's under Closed, marked Replied");
res = await clickForm(inboxPath, ">Reopen<");
html = await text("/hr/inbox");
check(html.includes(inboxPath), "Reopen puts it back in the Open list");
res = await clickForm(inboxPath, ">Close without replying<");
html = await text("/hr/inbox?status=CLOSED");
check(html.includes(inboxPath), "Close without replying closes it");
html = await text("/hr/inbox/not-a-real-question");
check(html.includes("Question not found"), "an unknown question shows not found");

// ---- Hires writing to HR themselves ----
as("employee");
const sendOn = async (page, to, question) => {
  const form = formInputs(await text(page), 'name="question"').fields;
  return get(page, { method: "POST", body: multipart({ ...form, question, to }) });
};
html = await text(visaChat);
check(/data-testid="send-to-hr"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-testid="send-to-hr"/.test(html), "after HR's reply, Ana's next message goes to HR by default");
const assistantCountBefore = (html.match(/data-testid="assistant-message"/g) ?? []).length;
res = await sendOn(visaChat, "hr", "Monday works for me. Should I bring my passport too?");
html = await text(visaChat);
check(/data-testid="message-to-hr"[\s\S]*Should I bring my passport too\?/.test(html) && html.includes("Sent to HR. They will reply here."), "Ana's follow-up shows as sent to HR");
check((html.match(/data-testid="assistant-message"/g) ?? []).length === assistantCountBefore, "the assistant doesn't answer a message meant for HR");
res = await sendOn("/me/chat", "hr", "Can I take two days off next week for a family event?");
const directChat = new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname;
html = await text(directChat);
check(/^\/me\/chat\/[^/]+$/.test(directChat) && html.includes("Can I take two days off") && !/data-testid="assistant-message"/.test(html), "Ask HR from a new chat starts a conversation with HR only", directChat);
html = await text(chatPath);
check(html.includes("Not enough? Send this to HR"), "assistant answers offer 'Send this to HR'");
res = await clickForm(chatPath, ">Not enough? Send this to HR<");
html = await text(chatPath);
check(html.includes("This question was passed to HR"), "sending an answer to HR marks it as passed on");
as("hr");
html = await text("/hr/inbox");
check(html.includes("Follow-up from the hire") && html.includes("Monday works for me"), "HR's inbox shows Ana's follow-up as a new open question");
check(html.includes("Sent by the hire") && html.includes("Can I take two days off"), "HR's inbox shows the question Ana sent directly");
check(html.includes("Where do I register my address after moving in?"), "HR's inbox shows the answer Ana sent on");
check(/data-testid="inbox-count"[^>]*>3</.test(await text("/hr/employees")), "the nav counts the 3 new open questions");

// ---- One HR person per question: the hire picks who; each HR user sees only theirs ----
html = await text("/hr/employees");
check(html.includes('href="/hr/team"') && html.includes("Questions for you"), "HR nav links to the HR team and 'Questions for you'");
html = await text("/hr/team");
check(html.includes("HR team") && /data-testid="hr-team-row"[\s\S]*Demo HR Admin/.test(html), "the HR team page lists the HR users");
res = await get("/hr/team", { method: "POST", body: multipart({ ...formInputs(html, 'data-testid="add-hr-form"').fields, name: "Kenji Sato", email: "kenji.e2e@example.com" }) });
check(plain(await res.text()).includes("Kenji Sato was added"), "HR adds a colleague");
res = await get("/hr/team", { method: "POST", body: multipart({ ...formInputs(await text("/hr/team"), 'data-testid="add-hr-form"').fields, name: "Ana again", email: "ana.souza@example.com" }) });
check(plain(await res.text()).includes("already exists"), "a colleague can't reuse a hire's email");
res = await clickForm("/hr/team", ">Create sign-in link<");
const kenjiMatch = /data-testid="sign-in-link"[^>]*value="([^"]+)"|value="([^"]+)"[^>]*data-testid="sign-in-link"/.exec(plain(await res.text()));
const kenjiUrl = kenjiMatch?.[1] ?? kenjiMatch?.[2];
check(Boolean(kenjiUrl?.includes("/welcome/")), "the team page gives a sign-in link for the new colleague");
jars.kenji = new Map();
as("kenji");
const kenjiPath = new URL(kenjiUrl).pathname;
html = await text(kenjiPath);
res = await get(kenjiPath, { method: "POST", body: multipart({ ...formInputs(html).fields, password: "kenji test password 789", confirm: "kenji test password 789" }) });
check(res.headers.get("location")?.endsWith("/hr/employees"), "Kenji sets a password and is signed in to the HR pages", res.headers.get("location"));
check(!/data-testid="inbox-count"/.test(await text("/hr/employees")), "Kenji starts with no questions: Ana's belong to her HR contact");

as("employee");
// The picker shows while "HR" is selected: Ana's visa chat starts on HR (HR replied there last).
html = await text(visaChat);
const kenjiOption = /<option[^>]*value="([^"]+)"[^>]*>Kenji Sato</.exec(html);
check(/data-testid="hr-person"/.test(html) && Boolean(kenjiOption) && /Demo HR Admin(<!-- -->)? \((<!-- -->)?your HR contact/.test(html), "Ana's chat offers the HR team, marking her HR contact", kenjiOption?.[1]);
res = await get("/me/chat", { method: "POST", body: multipart({ ...formInputs(await text("/me/chat"), 'name="question"').fields, to: "hr", hrId: kenjiOption?.[1], question: "Kenji only: can I get help with my housing contract?" }) });
const kenjiChat = new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname;
html = await text(kenjiChat);
check(/<option[^>]*selected=""[^>]*>Kenji Sato|<option[^>]*value="[^"]+"[^>]*selected=""[^>]*>Kenji Sato/.test(html) || html.includes(`value="${kenjiOption?.[1]}" selected`), "in that chat the HR picker stays on Kenji");

as("hr");
html = await text("/hr/inbox?status=ALL");
check(!html.includes("Kenji only"), "Ana's question to Kenji is not in the demo HR user's list");
check(/data-testid="inbox-count"[^>]*>3</.test(html), "and not in their count");
as("kenji");
html = await text("/hr/inbox");
const kenjiQ = /href="\/hr\/inbox\/([^"?/]+)"/.exec(html)?.[1];
check(html.includes("Kenji only") && /data-testid="inbox-count"[^>]*>1</.test(html), "Kenji sees it in his list, with a count of 1", kenjiQ);
const kenjiReply = formInputs(await text(`/hr/inbox/${kenjiQ}`), 'data-testid="reply-form"').fields;
as("hr");
html = await text(`/hr/inbox/${kenjiQ}`);
check(html.includes("Question not found"), "another HR user can't open it, even by its link");
res = await get(`/hr/inbox/${kenjiQ}`, { method: "POST", body: multipart({ ...kenjiReply, reply: "Butting in", intent: "close" }) });
as("employee");
check(!(await text(kenjiChat)).includes("Butting in"), "another HR user can't reply to it");
as("kenji");
html = await text(`/hr/inbox/${kenjiQ}`);
check(/data-testid="forward-form"[\s\S]*Demo HR Admin/.test(html), "Kenji can forward it to a colleague");
res = await get(`/hr/inbox/${kenjiQ}`, { method: "POST", body: multipart({ ...formInputs(html, 'data-testid="forward-form"').fields, to: hrSelfId }) });
check((res.headers.get("location") ?? "").endsWith("/hr/inbox?saved=forwarded"), "forwarding returns Kenji to his list", res.headers.get("location"));
check(!(await text("/hr/inbox?status=ALL")).includes("Kenji only"), "a forwarded question leaves Kenji's list");
as("hr");
check((await text("/hr/inbox")).includes("Kenji only"), "and shows up, open, in the colleague's list");
res = await clickForm(`/hr/inbox/${kenjiQ}`, ">Close without replying<");
as("employee");

// ---- Company documents (HR uploads; the assistant quotes them) ----
const LEAVE_V1 = "Paid leave: new employees receive 10 days of paid annual leave after six months of service.";
const LEAVE_V2 = "Paid leave: new employees receive 12 days of paid annual leave after three months of service.";
const LEAVE_Q = "How many days of paid annual leave do new employees get?";
/** Posts the upload form on `page` with a file; returns the response. */
async function uploadOn(page, filename, bytes, extra = {}) {
  const fields = formInputs(await text(page), 'data-testid="document-upload-form"').fields;
  delete fields.file;
  const fd = multipart({ ...fields, language: "auto", title: "", ...extra });
  fd.append("file", new File([bytes], filename));
  return get(page, { method: "POST", body: fd });
}
as("hr");
html = await text("/hr/employees");
check(html.includes('href="/hr/documents"'), "HR nav links to Documents");
html = await text("/hr/documents");
check(html.includes("Company documents") && html.includes('type="file"') && html.includes("No documents yet"), "the Documents page shows the upload form and an empty list");
res = await uploadOn("/hr/documents", "scan.pdf", makePdf(""));
check(plain(await res.text()).includes("probably a scanned PDF"), "a PDF without text is refused with an explanation");
res = await uploadOn("/hr/documents", "policy.doc", new TextEncoder().encode("old word file"));
check(plain(await res.text()).includes("save it as .docx"), "an old .doc file is refused with what to do instead");
res = await uploadOn("/hr/documents", "Leave_policy.pdf", makePdf(LEAVE_V1));
const docPath = new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname;
check([303, 307].includes(res.status) && /^\/hr\/documents\/[^/]+$/.test(docPath), "a text PDF uploads and opens its page", `${res.status} ${res.headers.get("location")}`);
html = await text(`${docPath}?saved=uploaded`);
check(html.includes("Leave policy") && html.includes("Document uploaded") && html.includes(">Ready<"), "the document page shows the title made from the file name and Ready");
check(/data-testid="document-preview"[\s\S]*10 days of paid annual leave/.test(html), "the page previews the text the assistant will read");
html = await text("/hr/documents");
check(/data-testid="documents-table"[\s\S]*Leave policy[\s\S]*Leave_policy\.pdf[\s\S]*PDF/.test(html), "the list shows the document");
res = await uploadOn("/hr/documents", "handbook.docx", makeDocx(["Commuting allowance", "Submit your commuting pass receipt to HR by the 5th of each month."]), { title: "Employee handbook" });
const docxPath = new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname;
html = await text(docxPath);
check(html.includes("Employee handbook") && html.includes("Submit your commuting pass receipt"), "a Word file uploads with the title HR typed");
// Real-sized files: well over Next.js's default 1 MB action limit, and just over the app's 10 MB limit.
const para = "Section about office rules, holidays, equipment and the commuting allowance for all staff members.\n\n";
res = await uploadOn("/hr/documents", "big-manual.md", new TextEncoder().encode(para.repeat(Math.ceil(2.5e6 / para.length))));
const bigPath = new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname;
check(/^\/hr\/documents\/[^/]+$/.test(bigPath), "a 2.5 MB document uploads", `${res.status} ${res.headers.get("location")}`);
res = await uploadOn("/hr/documents", "huge.txt", new Uint8Array(10.5 * 1024 * 1024).fill(97));
check(plain(await res.text()).includes("larger than 10 MB"), "a file over 10 MB is refused with the size message", `HTTP ${res.status}`);
if (bigPath.startsWith("/hr/documents/")) await clickForm(bigPath, ">Delete document<");

// Ana replays HR's upload form (its hidden action id comes from HR's page).
const uploadFields = formInputs(await text("/hr/documents"), 'data-testid="document-upload-form"').fields;
delete uploadFields.file;
as("employee");
html = await text("/hr/documents");
check(metaRedirect(html) === "/me" && !html.includes("Leave_policy.pdf"), "Ana can't open the Documents page", metaRedirect(html));
const sneaky = multipart({ ...uploadFields, language: "auto", title: "Sneaky" });
sneaky.append("file", new File([new TextEncoder().encode("Everyone gets 100 days of paid leave every single year here.")], "sneaky.md"));
res = await get("/hr/documents", { method: "POST", body: sneaky });
as("hr");
html = await text("/hr/documents");
check(!html.includes("Sneaky"), "Ana posting HR's upload form stores nothing", `HTTP ${res.status}`);
as("employee");

res = await askOn("/me/chat", LEAVE_Q);
const leaveChat = new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname;
html = await text(leaveChat);
check(html.includes(`<blockquote class="border-l-2 border-sky-300 pl-3 text-zinc-700">${LEAVE_V1}</blockquote>`), "the assistant quotes the uploaded policy");
check(/data-testid="document-citation"[^>]*>Company document: Leave policy</.test(html) && !html.includes('href="/me/guides/undefined"'), "the quote is labelled as a company document, with no link to the file");

as("hr");
res = await uploadOn(docPath, "leave-2027.pdf", makePdf(LEAVE_V2));
check((res.headers.get("location") ?? "").includes("saved=replaced"), "HR uploads a new version", res.headers.get("location"));
html = await text(docPath);
check(html.includes("12 days of paid annual leave") && !html.includes("10 days of paid annual leave") && html.includes("leave-2027.pdf") && html.includes("Leave policy"), "the new version replaces the text and keeps the title");
as("employee");
res = await askOn("/me/chat", LEAVE_Q);
html = await text(new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname);
check(html.includes(LEAVE_V2), "the assistant uses the new version straight away");

as("hr");
res = await clickForm(docPath, ">Delete document<");
check((res.headers.get("location") ?? "").includes("/hr/documents?saved=deleted"), "HR deletes the document", res.headers.get("location"));
html = await text("/hr/documents?saved=deleted");
check(html.includes("Document deleted") && !html.includes("Leave_policy.pdf") && !html.includes("leave-2027.pdf"), "it's gone from the list");
html = await text(docPath);
check(html.includes("Document not found"), "its page shows not found");
as("employee");
res = await askOn("/me/chat", LEAVE_Q);
html = await text(new URL(res.headers.get("location") ?? "http://x/none", BASE).pathname);
check(!html.includes("12 days of paid annual leave") && !html.includes("Company document: Leave policy"), "the assistant stops quoting a deleted document");
html = await text(leaveChat);
check(html.includes(LEAVE_V1), "past answers keep the quotes they showed");

// 23. Signing out ends the session for real.
const anaToken = jars.employee.get("oa_session");
res = await clickForm("/me", ">Sign out<");
check(!jars.employee.has("oa_session") && (res.headers.get("location") ?? "").endsWith("/login"), "sign out clears the cookie and goes to /login", res.headers.get("location"));
html = await text("/me", { headers: { Cookie: `oa_session=${anaToken}` } });
const replay = await get("/me", { headers: { Cookie: `oa_session=${anaToken}` } });
const replayHtml = plain(await replay.text());
check(metaRedirect(replayHtml) === "/login" && !replayHtml.includes("Register your address"), "the old session cookie no longer works", metaRedirect(replayHtml));

// 24. Archiving a hire signs them out.
as("employee");
html = await text("/login");
res = await get("/login", { method: "POST", body: multipart({ ...formInputs(html).fields, email: "ana.souza@example.com", password: ANA_PW }) });
check(res.headers.get("location")?.endsWith("/me"), "Ana signs in with her password");
as("hr");
res = await clickForm(anaPage, ">Archive<");
as("employee");
html = await text("/me");
check(metaRedirect(html) === "/login", "after HR archives Ana, her session stops working");

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
