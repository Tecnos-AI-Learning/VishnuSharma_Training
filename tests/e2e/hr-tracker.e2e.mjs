// End-to-end smoke test against a running `next start` on BASE. Submits real forms without JavaScript
// (progressive enhancement), the way a browser would before hydration.
const BASE = process.env.BASE ?? "http://127.0.0.1:3100";
let failures = 0;
const check = (ok, label, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
  if (!ok) failures++;
};
const get = (path, opts = {}) => fetch(BASE + path, { redirect: "manual", ...opts, headers: { ...(opts.method === "POST" ? { Origin: BASE } : {}), ...(opts.headers ?? {}) } });
const plain = (html) => html.replace(/<!-- -->/g, "");
const text = async (path) => plain(await (await get(path)).text());

/** Collects the named inputs of the Nth <form> in the HTML (hidden action fields included). */
function formInputs(html, index = 0) {
  const forms = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)];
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

// 1. Root redirects to the employee list.
let res = await get("/");
check([307, 308].includes(res.status) && res.headers.get("location")?.endsWith("/hr/employees"), "/ redirects to /hr/employees", `${res.status} ${res.headers.get("location")}`);

// 2. List shows the demo hires.
let html = await text("/hr/employees");
check(html.includes("Ana Souza") && html.includes("Minh Tran"), "list shows both demo hires");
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
const { fields: newFields } = formInputs(html);
const actionKeys = Object.keys(newFields).filter((k) => k.startsWith("$ACTION"));
check(actionKeys.length > 0, "new-hire form has server action fields", actionKeys.join(","));
const hire = {
  ...newFields,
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
res = await get("/hr/employees/new", { method: "POST", body: multipart({ ...formInputs(html).fields, ...hire, email: "csrf@example.com" }), headers: { Origin: "https://evil.example" } });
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
  ...formInputs(html).fields,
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
    body: multipart({ ...formInputs(page).fields, ...hire, fullName: email, email, hasDependents: "" }),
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

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
