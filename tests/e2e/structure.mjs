// اختبار الهيكل الجديد: نادٍ واحد – مجتمعان – مجموعات اهتمام متعددة
// يتحقق عبر المتصفح الفعلي + قاعدة البيانات من: التصنيف والنقل الموثق، فصل المجالات عن المجموعات،
// الانضمام لأكثر من مجموعة مع مجموعة رئيسية، خطة المجموعة، وعزل صلاحيات المشرفين.
// الاستخدام: SEED_ADMIN_PASSWORD=... node tests/e2e/structure.mjs   (الخادم على BASE + بيانات العرض)
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");

const BASE = process.env.BASE ?? "http://localhost:3000";
const ADMIN = [process.env.SEED_ADMIN_EMAIL ?? "admin@kayan.local", process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!2026"];
const DEMO_PW = "Demo@2026";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgres://kayan:kayan_dev@localhost:5432/kayan" });
await db.connect();
const one = async (q, p = []) => (await db.query(q, p)).rows[0];
const T = Date.now().toString(36);
const results = [], errors = [];
const check = (name, cond, detail = "") => { results.push({ name, ok: !!cond }); console.log(`${cond ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`); };
async function step(name, fn) { try { await fn(); } catch (e) { check(name, false, e.message.split("\n")[0] + " @" + ((e.stack ?? "").match(/structure\.mjs:(\d+)/)?.[1] ?? "?")); } }
const browser = await chromium.launch();
async function session(email, pw) {
  const ctx = await browser.newContext({ locale: "ar-SA", timezoneId: "Asia/Riyadh" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`pageerror ${page.url()}: ${e.message}`));
  page.on("dialog", (d) => d.accept());
  await page.goto(BASE + "/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', pw);
  await Promise.all([page.waitForURL(/\/(app|admin|club)/, { timeout: 30000 }), page.click('button[type="submit"]')]);
  return page;
}
async function submit(form) {
  await form.locator('button[type="submit"]').last().click();
  const msg = form.locator('[role="status"], [role="alert"]').first();
  await msg.waitFor({ timeout: 30000 });
  const text = (await msg.innerText()).trim();
  if ((await msg.getAttribute("role")) === "alert") throw new Error("خطأ من الخادم: " + text);
  return text;
}
const formWith = (page, sel) => page.locator("form").filter({ has: page.locator(sel) }).first();
const openAll = (page) => page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
async function waitFor(fn, ms = 20000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 300)); } return false; }

// ─── التجهيز: عضو واعد + مجموعتان مفتوحتان مؤقتاً في مجتمع الموهوبين ───
const EMAIL = "member.06@kayan.demo";
const u = await one(`select id from users where email=$1`, [EMAIL]);
const gifted = await one(`select id from clubs where tier='gifted'`);
const promising = await one(`select id from clubs where tier='promising'`);
const [gA, gB] = (await db.query(`select id, name, join_policy from specializations where club_id=$1 and active order by sort_order, name limit 2`, [gifted.id])).rows;
const aiGroup = await one(`select s.id from specializations s join users x on x.id=s.supervisor_user_id where x.email='supervisor.ai@kayan.demo' limit 1`);
const sciGroup = await one(`select s.id from specializations s join users x on x.id=s.supervisor_user_id where x.email='supervisor.science@kayan.demo' and s.club_id=$1 limit 1`, [gifted.id]);
// حالة نظيفة للعضو: واعد، بلا مجموعات (تُعاد قابلية تكرار الاختبار)
await db.query(`delete from specialization_members where user_id=$1`, [u.id]);
await db.query(`update memberships set status='ended' where user_id=$1 and club_id=$2`, [u.id, gifted.id]);
await db.query(`insert into memberships (user_id, club_id, status) values ($1,$2,'active') on conflict (user_id, club_id) do update set status='active'`, [u.id, promising.id]);
await db.query(`update member_profiles set classification='promising' where user_id=$1`, [u.id]);
await db.query(`update specializations set join_policy='open' where id = any($1)`, [[gA.id, gB.id]]);

try {
  // 1) الواعد لا يُعرض عليه الانضمام لمجموعات مجتمع الموهوبين
  await step("عزل مجموعات الموهوبين عن الواعدين", async () => {
    const m = await session(EMAIL, DEMO_PW);
    await m.goto(BASE + `/app/specializations/${gA.id}`);
    const joinForms = await m.locator('form:has(input[name="specializationId"]) button[type="submit"]').count();
    check("[الواعدون] لا يظهر زر الانضمام لمجموعة في مجتمع الموهوبين", joinForms === 0, `${joinForms} زر`);
    await m.goto(BASE + "/app");
    const home = await m.locator("main").innerText();
    check("[الرئيسية] تعرض نوع العضوية «واعد بالموهبة»", home.includes("واعد بالموهبة"));
    await m.context().close();
  });

  // 2) التصنيف والنقل بقرار إداري موثق
  const admin = await session(...ADMIN);
  await step("التصنيف والنقل", async () => {
    await admin.goto(BASE + `/admin/members/${u.id}?tab=memberships`);
    const form = formWith(admin, 'select[name="classification"]');
    await form.locator('select[name="classification"]').selectOption("gifted");
    await form.locator('select[name="toClubId"]').selectOption(gifted.id);
    await form.locator('[name="reason"]').fill("");
    let blocked = false;
    try { await submit(form); } catch { blocked = true; }
    check("[التصنيف] رفض النقل دون سبب موثق", blocked || (await one(`select classification from member_profiles where user_id=$1`, [u.id])).classification === "promising");
    await admin.goto(BASE + `/admin/members/${u.id}?tab=memberships`);
    const f2 = formWith(admin, 'select[name="classification"]');
    await f2.locator('select[name="classification"]').selectOption("gifted");
    await f2.locator('select[name="toClubId"]').selectOption(gifted.id);
    await f2.locator('[name="reason"]').fill(`اجتاز معايير التصنيف ${T}`);
    await submit(f2);
    const r = await one(`select p.classification,
      (select status from memberships where user_id=$1 and club_id=$2) g, (select status from memberships where user_id=$1 and club_id=$3) pr,
      (select count(*)::int from membership_changes where user_id=$1 and reason like $4) logs from member_profiles p where p.user_id=$1`, [u.id, gifted.id, promising.id, `%${T}%`]);
    check("[التصنيف] تغيّر التصنيف إلى موهوب", r.classification === "gifted");
    check("[النقل] عضوية نشطة في مجتمع الموهوبين وإنهاء عضوية الواعدين", r.g === "active" && r.pr === "ended", `موهوبين: ${r.g}، واعدين: ${r.pr}`);
    check("[السجل] تسجيل قرار النقل في سجل تغييرات العضوية", r.logs >= 1, `${r.logs} قيد`);
    await admin.goto(BASE + `/admin/members/${u.id}?tab=memberships`);
    check("[السجل] ظهور السجل التاريخي في ملف العضو", (await admin.locator("main").innerText()).includes(T));
  });

  // 3) الانضمام لأكثر من مجموعة + مجموعة رئيسية
  const m = await session(EMAIL, DEMO_PW);
  await step("مجموعات متعددة", async () => {
    for (const g of [gA, gB]) {
      await m.goto(BASE + `/app/specializations/${g.id}`);
      await formWith(m, `input[name="specializationId"][value="${g.id}"]`).locator('button[type="submit"]').click();
      // بعد النجاح تتحول الصفحة إلى وضع العضو فيختفي النموذج؛ نتحقق من قاعدة البيانات
      await waitFor(async () => (await one(`select status from specialization_members where user_id=$1 and specialization_id=$2`, [u.id, g.id]))?.status === "active");
    }
    const rows = (await db.query(`select specialization_id, status, is_primary from specialization_members where user_id=$1`, [u.id])).rows;
    check("[المجموعات] الانضمام إلى مجموعتي اهتمام", rows.filter((r) => r.status === "active").length === 2, `${rows.length} عضوية`);
    check("[المجموعات] مجموعة رئيسية واحدة فقط (الأولى)", rows.filter((r) => r.is_primary).length === 1 && rows.find((r) => r.is_primary)?.specialization_id === gA.id);
    await m.goto(BASE + `/app/specializations/${gB.id}`);
    await formWith(m, 'input[name="specializationId"]').filter({ hasText: /رئيسية/ }).locator('button[type="submit"]').click();
    await waitFor(async () => (await one(`select is_primary from specialization_members where user_id=$1 and specialization_id=$2`, [u.id, gB.id]))?.is_primary);
    const p = (await db.query(`select specialization_id from specialization_members where user_id=$1 and is_primary`, [u.id])).rows;
    check("[المجموعات] تغيير المجموعة الرئيسية", p.length === 1 && p[0].specialization_id === gB.id);
    const mem = await one(`select status from memberships where user_id=$1 and club_id=$2`, [u.id, gifted.id]);
    check("[المجموعات] الانضمام للمجموعات لا يغيّر عضوية المجتمع الأساسية", mem.status === "active");
    await m.goto(BASE + "/app/specializations");
    const t = await m.locator("main").innerText();
    check("[مجموعات اهتماماتي] تعرض المجموعتين", t.includes(gA.name) && t.includes(gB.name));
    await m.goto(BASE + "/app/specializations/explore");
    const ex = await m.locator("main article").allInnerTexts();
    check("[استكشف] لا تظهر فيه المجموعات التي انضم إليها العضو", !ex.some((x) => x.includes(gA.name) || x.includes(gB.name)), `${ex.length} مجموعة متاحة`);
  });

  // 4) مجالات الاهتمام منفصلة عن مجموعات الاهتمام
  await step("فصل المجالات عن المجموعات", async () => {
    const before = (await one(`select count(*)::int c from specialization_members where user_id=$1`, [u.id])).c;
    await m.goto(BASE + "/app/interests");
    const radios = m.locator('input[type="radio"][value="interest"]');
    const n = await radios.count();
    await m.locator('label:has(input[type="radio"][value="interest"])').nth(n - 1).click();
    await submit(formWith(m, 'input[type="radio"][value="interest"]'));
    const after = (await one(`select count(*)::int c from specialization_members where user_id=$1`, [u.id])).c;
    const ints = (await one(`select count(*)::int c from member_interests where user_id=$1 and source='self'`, [u.id])).c;
    check("[المجالات] حفظ مجال اهتمام في ملف العضو", ints >= 1, `${ints} مجال`);
    check("[المجالات] اختيار مجال لا يُنشئ عضوية في مجموعة", before === after, `${before} → ${after}`);
    // مجال واحد بحالتين في قاعدة البيانات يظهر مرة واحدة فقط
    const dup = await one(`select i.id, i.name from interests i where i.active order by i.sort_order limit 1`);
    await db.query(`insert into member_interests (user_id, interest_id, kind, source) values ($1,$2,'interest','self'),($1,$2,'explore','self') on conflict do nothing`, [u.id, dup.id]);
    await m.goto(BASE + "/app/interests");
    const chips = await m.locator('section[aria-label^="ميولي"] span.rounded-full').allInnerTexts();
    check("[المجالات] المجال لا يتكرر في ملخص الميول", chips.filter((c) => c.includes(dup.name)).length === 1, `${chips.filter((c) => c.includes(dup.name)).length} مرة`);
  });

  // 5) خطة المجموعة بواسطة مشرفها + التقدم + ظهورها للأعضاء
  await step("خطة المجموعة", async () => {
    const sup = await session("supervisor.ai@kayan.demo", DEMO_PW);
    await sup.goto(BASE + `/admin/specializations/${aiGroup.id}?tab=plan`);
    await openAll(sup);
    const pf = sup.locator("form").filter({ has: sup.locator('input[name="specializationId"]') }).filter({ has: sup.locator('input[name="title"]') }).last();
    await pf.locator('input[name="title"]').fill(`خطة الفصل ${T}`);
    if (await pf.locator('[name="goal"]').count()) await pf.locator('[name="goal"]').fill("بناء مشروعات ذكاء اصطناعي تطبيقية");
    if (await pf.locator('select[name="status"]').count()) await pf.locator('select[name="status"]').selectOption("active");
    await submit(pf);
    const plan = await one(`select id from group_plans where title=$1`, [`خطة الفصل ${T}`]);
    check("[الخطة] إنشاء خطة لمجموعة الاهتمام", plan);
    await sup.goto(BASE + `/admin/specializations/${aiGroup.id}?tab=plan`);
    await openAll(sup);
    for (const [title, progress] of [[`مبادرة النماذج ${T}`, 100], [`نشاط البيانات ${T}`, 0]]) {
      const f = sup.locator("form").filter({ has: sup.locator(`input[name="planId"][value="${plan.id}"]`) }).first();
      await f.locator('input[name="title"]').fill(title);
      await f.locator('input[name="progress"]').fill(String(progress));
      await f.locator('select[name="status"]').selectOption(progress === 100 ? "done" : "planned");
      await submit(f);
      await sup.goto(BASE + `/admin/specializations/${aiGroup.id}?tab=plan`);
      await openAll(sup);
    }
    const p = await one(`select count(*)::int items, round(avg(progress) filter (where parent_id is null))::int progress from plan_items where plan_id=$1`, [plan.id]);
    check("[الخطة] إضافة بنود ونسبة تقدم محسوبة تلقائياً", p.items === 2 && p.progress === 50, `${p.items} بند، ${p.progress}%`);
    await sup.goto(BASE + `/admin/specializations/${aiGroup.id}?tab=settings`);
    const t = await sup.locator("main").innerText();
    check("[الصلاحيات] مشرف المجموعة لا يرى زر حذف مجموعته", !t.includes("منطقة الخطر"));
    check("[الصلاحيات] حقول المجتمع والمشرف للعرض فقط لمشرف المجموعة", await sup.locator('select[name="clubId"]').isDisabled());
    // عزل المشرف عن مجموعة لا يشرف عليها
    const res = await sup.goto(BASE + `/admin/specializations/${sciGroup.id}`);
    const body = await sup.locator("body").innerText();
    check("[الصلاحيات] مشرف مجموعة لا يصل إلى مجموعة أخرى", res.status() === 404 || /غير موجود|لا تملك|404/.test(body), `HTTP ${res.status()}`);
    const res2 = await sup.goto(BASE + "/admin/settings");
    check("[الصلاحيات] مشرف المجموعة لا يصل إلى إعدادات النظام", res2.status() === 404 || res2.status() === 403 || !/\/admin\/settings/.test(sup.url()) || /لا تملك|غير موجود/.test(await sup.locator("body").innerText()));
    await sup.context().close();
    // عضو المجموعة يرى الخطة في مساحة المجموعة (إن كانت مرئية للأعضاء)
    await db.query(`insert into specialization_members (specialization_id, user_id, status) values ($1,$2,'active') on conflict (specialization_id, user_id) do update set status='active'`, [aiGroup.id, u.id]);
    await db.query(`update group_plans set visible_to_members=true where id=$1`, [plan.id]);
    await m.goto(BASE + `/app/specializations/${aiGroup.id}?tab=plan`);
    check("[الخطة] ظهور الخطة للعضو في مساحة المجموعة", (await m.locator("main").innerText()).includes(`خطة الفصل ${T}`));
    await m.goto(BASE + `/app/specializations/${aiGroup.id}?tab=calendar`);
    check("[التقويم] تقويم المجموعة يعمل", (await m.locator("main").innerText()).length > 50);
  });

  // 6) صفحات المجتمعين
  await step("صفحات المجتمعين", async () => {
    await m.goto(BASE + `/app/communities/${gifted.id}`);
    const t = await m.locator("main").innerText();
    check("[مجتمع الموهوبين] صفحة المجتمع تعرض مجموعات الاهتمام", t.includes(gA.name) || t.includes(gB.name));
    await m.goto(BASE + `/app/communities/${promising.id}`);
    const t2 = await m.locator("main").innerText();
    check("[مجتمع الواعدين] تظهر للعضو بوضع تعريفي دون عضوية", !/انضم إلى المجتمع/.test(t2) && t2.length > 50);
  });
} finally {
  // إعادة سياسات الانضمام الأصلية
  for (const g of [gA, gB]) await db.query(`update specializations set join_policy=$2 where id=$1`, [g.id, g.join_policy]);
  await browser.close();
  await db.end();
}
for (const e of errors) console.log("  ! " + e);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} نجح${errors.length ? ` · ${errors.length} خطأ متصفح` : ""}`);
process.exit(failed.length || errors.length ? 1 : 0);
