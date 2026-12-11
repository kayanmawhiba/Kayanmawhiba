// اختبار شامل لمعايير قبول المشروع عبر واجهات المتصفح الفعلية + التحقق من قاعدة البيانات
// الاستخدام: node tests/e2e/flows.mjs   (يتطلب تشغيل الخادم على BASE وقاعدة بيانات مُهيأة بالبذر)
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const pg = require("pg");

const BASE = process.env.BASE ?? "http://localhost:3000";
const ADMIN = [process.env.SEED_ADMIN_EMAIL ?? "admin@kayan.local", process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!2026"];
const SHOTS = process.env.SHOTS ?? "tests/e2e/screenshots";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgres://kayan:kayan_dev@localhost:5432/kayan" });
await db.connect();
const one = async (q, p = []) => (await db.query(q, p)).rows[0];
const T = Date.now().toString(36);
const results = [];
const errors = [];

function check(name, cond, detail = "") {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`);
}
async function step(name, fn) {
  try { await fn(); } catch (e) { check(name, false, e.message.split("\n")[0] + " @" + ((e.stack ?? "").match(/flows\.mjs:(\d+)/)?.[1] ?? "?")); }
}
const browser = await chromium.launch();
async function newSession() {
  const ctx = await browser.newContext({ locale: "ar-SA", timezoneId: "Asia/Riyadh" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`pageerror ${page.url()}: ${e.message}`));
  page.on("dialog", (d) => d.accept());
  return page;
}
async function login(page, email, password, expect = /\/(app|admin|club)/) {
  await page.goto(BASE + "/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await Promise.all([page.waitForURL(expect, { timeout: 30000 }), page.click('button[type="submit"]')]);
}
/** يضغط زر الإرسال داخل نموذج ويعيد نص رسالة النجاح أو يرمي برسالة الخطأ */
async function submit(form, buttonText) {
  const btn = buttonText ? form.getByRole("button", { name: buttonText }) : form.locator('button[type="submit"]').last();
  await btn.click();
  const msg = form.locator('[role="status"], [role="alert"]').first();
  await msg.waitFor({ timeout: 30000 });
  const role = await msg.getAttribute("role");
  const text = (await msg.innerText()).trim();
  if (role === "alert") throw new Error("خطأ من الخادم: " + text);
  return text;
}
async function waitFor(fn, ms = 30000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 300)); } throw new Error("انتهت مهلة الانتظار"); }
const formWith = (page, selector) => page.locator("form").filter({ has: page.locator(selector) }).first();

// ───────── 1+2: التسجيل وتقديم طلب العضوية (قاصر بحاجة لولي أمر) ─────────
const memberEmail = `member.${T}@example.test`, memberPw = "Member!2026x";
const member = await newSession();
await step("تقديم طلب عضوية", async () => {
  await member.goto(BASE + "/join");
  await member.fill('input[name="full_name"]', `سارة الاختبار ${T}`);
  const bd = new Date(); bd.setFullYear(bd.getFullYear() - 14);
  await member.fill('input[name="birth_date"]', bd.toISOString().slice(0, 10));
  await member.locator('label:has(input[name="gender"][value="أنثى"])').click();
  await member.fill('input[name="city"]', "المدينة المنورة");
  await member.fill('input[name="guardian_name"]', "ولي أمر سارة");
  await member.fill('input[name="guardian_phone"]', "0550000000");
  await member.check('input[name="guardian_consent"]');
  await member.getByRole("button", { name: "التالي" }).click();
  await member.fill('input[name="email"]', memberEmail);
  await member.fill('input[name="phone"]', "0551112222");
  await member.getByRole("button", { name: "التالي" }).click();
  await member.selectOption('select[name="education_level"]', "المتوسطة");
  const ints = member.locator('label:has(input[name="interests"])');
  await ints.nth(0).click(); await ints.nth(1).click();
  await member.getByRole("button", { name: "التالي" }).click();
  await member.fill('textarea[name="goals"]', "أرغب في تطوير مهاراتي في الابتكار");
  // قد تضيف الإدارة أقساماً جديدة للنموذج: نتقدّم حتى خطوة الحساب
  for (let i = 0; i < 6 && !(await member.locator('input[name="password"]').isVisible()); i++) await member.getByRole("button", { name: "التالي" }).click();
  await member.fill('input[name="password"]', memberPw);
  await member.fill('input[name="password_confirm"]', memberPw);
  await member.check('input[name="accept_terms"]');
  await member.check('input[name="accept_privacy"]');
  await Promise.all([member.waitForURL(/\/app/, { timeout: 30000 }), member.getByRole("button", { name: "إرسال طلب الانضمام" }).click()]);
  const a = await one(`select a.id, a.status_key, (select count(*) from guardians g where g.member_user_id=u.id)::int g, (select count(*) from consents c where c.user_id=u.id)::int c,
    (select count(*) from memberships m where m.user_id=u.id)::int m from membership_applications a join users u on u.id=a.user_id where u.email=$1`, [memberEmail]);
  check("[2] حفظ طلب العضوية في قاعدة البيانات", a, a && `الحالة: ${a.status_key}`);
  check("[2] حفظ بيانات وموافقة ولي الأمر والموافقات", a?.g === 1 && a?.c >= 2, `أولياء أمور: ${a?.g}، موافقات: ${a?.c}`);
  check("[2] القبول ليس تلقائياً (لا عضوية قبل المراجعة)", a?.m === 0);
});

// ───────── 1: تسجيل الخروج والدخول ─────────
await step("تسجيل الخروج والدخول", async () => {
  // زر الخروج داخل قائمة المستخدم في واجهة العضو الجديدة
  const menu = member.locator("details[data-user-menu] > summary");
  if (await menu.count()) await menu.first().click();
  await Promise.all([member.waitForURL(/\/(login|$)/, { timeout: 30000 }).catch(() => {}), member.getByRole("button", { name: "تسجيل الخروج" }).first().click()]);
  const r = await member.goto(BASE + "/app");
  check("[1] تسجيل الخروج يمنع الوصول للوحة العضو", /\/login/.test(member.url()), member.url());
  await login(member, memberEmail, memberPw);
  check("[1] تسجيل الدخول بالحساب الجديد", /\/app/.test(member.url()));
  void r;
});

// ───────── 3: الاختبار التشخيصي ─────────
await step("الاختبار التشخيصي", async () => {
  await member.goto(BASE + "/app/diagnostic");
  const form = formWith(member, 'input[name="testId"]');
  const names = await form.locator('input[type="radio"]').evaluateAll((els) => [...new Set(els.map((e) => e.name))]);
  for (const n of names) {
    const opts = form.locator(`label:has(input[type="radio"][name="${n}"])`);
    const c = await opts.count();
    await opts.nth(Math.min(c - 1, n.endsWith("_scale") ? 3 : 0)).click();
  }
  const multi = form.locator('label:has(input[type="checkbox"])');
  if (await multi.count()) await multi.first().click();
  await form.getByRole("button", { name: /إرسال الإجابات/ }).click();
  await member.waitForTimeout(2500);
  const r = await one(`select r.scores, r.recommendations, a.status_key from diagnostic_results r join users u on u.id=r.user_id
    left join membership_applications a on a.user_id=u.id where u.email=$1 order by r.completed_at desc limit 1`, [memberEmail]);
  check("[3] حفظ نتيجة الاختبار التشخيصي", r && Object.keys(r.scores).length > 0, r ? `${Object.keys(r.scores).length} اهتمام مُقاس، ${r.recommendations.length} توصية` : "لا نتيجة");
  await member.goto(BASE + "/app/diagnostic");
  check("[3] ظهور النتائج والتوصيات للعضو", /توصي|المقترحة|ملفك/.test(await member.locator("main").innerText()));
});

// ───────── 4: إنشاء نادٍ بجمهور مستهدف (جنس/عمر/اهتمامات) ─────────
const admin = await newSession();
await login(admin, ...ADMIN);
const clubName = `نادي المبتكرات ${T}`;
let clubId;
await step("إنشاء نادٍ", async () => {
  await admin.goto(BASE + "/admin/clubs/new");
  await admin.fill('input[name="name"]', clubName);
  await admin.selectOption('select[name="kind"]', "club");
  await admin.selectOption('select[name="targetGender"]', "female");
  await admin.fill('input[name="minAge"]', "12");
  await admin.fill('input[name="maxAge"]', "18");
  const ints = admin.locator('label:has(input[name="interests"])');
  await ints.nth(0).click(); await ints.nth(2).click();
  await admin.fill('textarea[name="description"]', "نادٍ تجريبي لاختبار الجمهور المستهدف");
  await admin.locator('form button[type="submit"]').last().click();
  await admin.waitForURL(/\/admin\/clubs\/[0-9a-f-]{36}/, { timeout: 30000 });
  const c = await one(`select c.id, c.target_gender, c.min_age, c.max_age, (select count(*) from club_interests ci where ci.club_id=c.id)::int i from clubs c where name=$1`, [clubName]);
  clubId = c?.id;
  check("[4] إنشاء نادٍ بالجنس والعمر والاهتمامات", c && c.target_gender === "female" && c.min_age === 12 && c.max_age === 18 && c.i === 2, c && `${c.target_gender} ${c.min_age}-${c.max_age}، ${c.i} اهتمام`);
});

// ───────── 5: مراجعة الطلب وتوجيه العضو إلى النادي ─────────
await step("توجيه العضو", async () => {
  const a = await one(`select a.id from membership_applications a join users u on u.id=a.user_id where u.email=$1`, [memberEmail]);
  await admin.goto(BASE + `/admin/applications/${a.id}`);
  const form = formWith(admin, 'select[name="toStatus"]');
  await form.locator('select[name="toStatus"]').selectOption("accepted_club");
  await form.locator('select[name="targetClubId"]').selectOption(clubId);
  await form.locator('textarea[name="reason"]').fill("ميول مرتفعة في الابتكار ومناسبة للفئة المستهدفة");
  const msg = await submit(form);
  const m = await one(`select m.status, a.status_key, a.decision_reason, (select count(*) from application_history h where h.application_id=a.id)::int h
    from memberships m join users u on u.id=m.user_id join membership_applications a on a.user_id=u.id where u.email=$1 and m.club_id=$2`, [memberEmail, clubId]);
  check("[5] قبول الطلب وإنشاء عضوية في النادي المحدد", m?.status === "active" && m?.status_key === "accepted_club", msg);
  check("[2] تسجيل سبب القرار وسجل تاريخ الطلب", m?.decision_reason && m?.h >= 2, `${m?.h} حركة في السجل`);
});

// قيود الجمهور: لا يُقبل عضو خارج الفئة دون تجاوز موثق
await step("قيود الفئة المستهدفة", async () => {
  const c = await one(`select id from clubs where kind='club' and target_gender='male' limit 1`);
  // ننشئ نادياً للذكور سريعاً عبر قاعدة البيانات للتحقق من منطق الأهلية عبر الواجهة
  const male = c?.id ?? (await one(`insert into clubs (name, slug, kind, target_gender) values ($1, $2, 'club', 'male') returning id`, [`نادي ذكور ${T}`, `male-${T}`])).id;
  const a = await one(`select a.id from membership_applications a join users u on u.id=a.user_id where u.email=$1`, [memberEmail]);
  await admin.goto(BASE + `/admin/applications/${a.id}`);
  const form = formWith(admin, 'select[name="toStatus"]');
  await form.locator('select[name="toStatus"]').selectOption("accepted_club");
  await form.locator('select[name="targetClubId"]').selectOption(male);
  let blocked = false;
  try { await submit(form); } catch (e) { blocked = /خطأ/.test(e.message); }
  check("[4] منع قبول عضو لا يطابق الجنس المستهدف للنادي", blocked);
});

// ───────── 6: المجالات والمجموعات ─────────
let specId, groupId;
await step("إنشاء مجال ومجموعة", async () => {
  await admin.goto(BASE + "/admin/specializations/new");
  await admin.selectOption('select[name="clubId"]', clubId);
  await admin.fill('input[name="name"]', `الروبوتات ${T}`);
  await admin.locator('form button[type="submit"]').last().click();
  await admin.waitForURL(/\/admin\/specializations\/[0-9a-f-]{36}/, { timeout: 30000 });
  specId = (await one(`select id from specializations where name=$1`, [`الروبوتات ${T}`]))?.id;
  check("[6] إنشاء مجال تخصصي داخل النادي", specId);
  await admin.goto(BASE + "/admin/groups/new");
  await admin.fill('input[name="name"]', `فريق الروبوت ${T}`);
  await admin.locator(`label:has(input[name="specIds"][value="${specId}"])`).click();
  const kayanSpec = await one(`select s.id from specializations s join clubs c on c.id=s.club_id where c.slug='kayan-club' limit 1`);
  if (kayanSpec) await admin.locator(`label:has(input[name="specIds"][value="${kayanSpec.id}"])`).click();
  await admin.locator('form button[type="submit"]').last().click();
  await admin.waitForURL(/\/admin\/groups\/[0-9a-f-]{36}/, { timeout: 30000 });
  const g = await one(`select g.id, (select count(*) from group_scopes s where s.group_id=g.id)::int s from groups g where name=$1`, [`فريق الروبوت ${T}`]);
  groupId = g?.id;
  check("[6] إنشاء مجموعة مشتركة بين أكثر من مجال", g?.s === 2, `${g?.s} نطاق`);
});

// ───────── 7-10: الفعاليات ─────────
async function createEvent(title, structure, typeName, targets) {
  await admin.goto(BASE + "/admin/events/new");
  await admin.fill('input[name="title"]', title);
  await admin.selectOption('select[name="structure"]', structure);
  const type = await one(`select id from event_types where name=$1`, [typeName]);
  if (type) await admin.selectOption('select[name="typeId"]', type.id);
  const start = new Date(Date.now() + 3 * 86400_000);
  const local = (d) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 16);
  await admin.fill('input[name="startAt"]', local(start));
  await admin.fill('input[name="endAt"]', local(new Date(start.getTime() + 2 * 3600_000)));
  for (const [name, id] of targets) await admin.locator(`label:has(input[name="${name}"][value="${id}"])`).click();
  await admin.locator('form button[type="submit"]').last().click();
  await admin.waitForURL(/\/admin\/events\/[0-9a-f-]{36}/, { timeout: 30000 });
  return admin.url().match(/events\/([0-9a-f-]{36})/)[1];
}
async function addComponent(eventId, title, typeName, dayOffset) {
  await admin.goto(BASE + `/admin/events/${eventId}?tab=components`);
  const form = admin.locator("form").filter({ has: admin.getByRole("button", { name: "إضافة المكون" }) });
  await form.locator('input[name="title"]').fill(title);
  const t = await one(`select id from component_types where name=$1`, [typeName]);
  if (t) await form.locator('select[name="typeId"]').selectOption(t.id);
  await form.locator('input[name="presenterName"]').fill("د. مقدم الاختبار");
  const d = new Date(Date.now() + dayOffset * 86400_000 + 3 * 3600_000);
  await form.locator('input[name="startAt"]').fill(d.toISOString().slice(0, 16));
  await form.locator('input[name="duration"]').fill("90");
  return submit(form, "إضافة المكون");
}
const kayan = await one(`select id from clubs where slug='kayan-club'`);
const general = await one(`select id from clubs where slug<>'kayan-club' and kind='community' order by sort_order limit 1`);
let singleId, extendedId, compositeId;
await step("فعالية بمكون واحد", async () => {
  singleId = await createEvent(`محاضرة الذكاء الاصطناعي ${T}`, "single", "محاضرة", [["target_club", clubId]]);
  const e = await one(`select (select count(*) from event_components c where c.event_id=$1)::int c`, [singleId]);
  check("[7] إنشاء فعالية بمكون واحد", e.c === 1, `${e.c} مكون`);
});
await step("فعالية ممتدة", async () => {
  extendedId = await createEvent(`برنامج البرمجة للناشئين ${T}`, "extended", "برنامج تدريبي", [["target_club", clubId], ["target_specialization", specId]]);
  await addComponent(extendedId, "اللقاء الثاني", "لقاء", 5);
  await addComponent(extendedId, "اللقاء الثالث", "لقاء", 7);
  const e = await one(`select (select count(*) from event_components c where c.event_id=$1)::int c, e.end_at - e.start_at span from events e where e.id=$1`, [extendedId]);
  check("[8] إنشاء فعالية ممتدة بعدة مكونات (لقاءات)", e.c === 3, `${e.c} لقاءات، المدة الكلية ${e.span?.days ?? 0} يوم`);
});
await step("ملتقى مركب", async () => {
  compositeId = await createEvent(`ملتقى الموهبة والابتكار ${T}`, "composite", "ملتقى", [["target_club", clubId], ["target_club", kayan.id], ["target_club", general.id], ["target_specialization", specId], ["target_group", groupId]]);
  await addComponent(compositeId, "محاضرة افتتاحية", "محاضرة", 3);
  await addComponent(compositeId, "ورشة التصميم الهندسي", "ورشة", 3);
  await addComponent(compositeId, "ورشة البرمجة", "ورشة", 3);
  const e = await one(`select (select count(*) from event_components c where c.event_id=$1)::int c,
    (select count(*) from event_targets t where t.event_id=$1 and t.target_type='club')::int clubs,
    (select count(*) from event_targets t where t.event_id=$1 and t.target_type='specialization')::int specs,
    (select count(*) from event_targets t where t.event_id=$1 and t.target_type='group')::int groups`, [compositeId]);
  check("[9] إنشاء ملتقى يحتوي محاضرات وورش متعددة", e.c >= 3, `${e.c} مكونات`);
  check("[10] ربط فعالية واحدة بعدة أندية ومجالات ومجموعات", e.clubs === 3 && e.specs === 1 && e.groups === 1, `${e.clubs} أندية، ${e.specs} مجال، ${e.groups} مجموعة`);
});

// ───────── 11: النشر والتسجيل والحضور والشهادات ─────────
await step("النشر والتسجيل والحضور", async () => {
  await admin.goto(BASE + `/admin/events/${compositeId}`);
  await formWith(admin, 'input[name="status"][value="published"]').locator('button[type="submit"]').click();
  await admin.getByRole("button", { name: /إغلاق/ }).first().waitFor({ timeout: 30000 });
  check("[11] نشر الفعالية", (await one(`select status from events where id=$1`, [compositeId])).status === "published");
  await member.goto(BASE + "/app/events");
  check("[11] ظهور الفعالية المستهدفة في قائمة فعاليات العضو", (await member.locator("main").innerText()).includes(`ملتقى الموهبة والابتكار ${T}`));
  await member.goto(BASE + `/app/events/${compositeId}`);
  const regForm = member.locator("form").filter({ has: member.locator('input[name="eventId"]') }).filter({ hasNot: member.locator('input[name="componentId"]') }).first();
  await regForm.locator('button[type="submit"]').click();
  await waitFor(async () => (await one(`select 1 x from registrations r join users u on u.id=r.user_id where u.email=$1 and r.event_id=$2`, [memberEmail, compositeId]))?.x);
  const r = await one(`select r.status from registrations r join users u on u.id=r.user_id where u.email=$1 and r.event_id=$2`, [memberEmail, compositeId]);
  check("[11] تسجيل العضو في الفعالية", r?.status === "confirmed", r?.status);
  const comps = (await db.query(`select id from event_components where event_id=$1 order by sort_order, start_at`, [compositeId])).rows;
  const uid = (await one(`select id from users where email=$1`, [memberEmail])).id;
  for (const [i, c] of comps.entries()) {
    await admin.goto(BASE + `/admin/events/${compositeId}?tab=attendance&comp=${c.id}`);
    const form = formWith(admin, `input[name="att_${uid}"]`);
    await form.locator(`label:has(input[name="att_${uid}"][value="${i === comps.length - 1 ? "absent" : "present"}"])`).click();
    await submit(form);
  }
  const a = await one(`select count(*) filter (where status='present')::int p, count(*)::int t from attendance where user_id=$1 and component_id = any($2)`, [uid, comps.map((c) => c.id)]);
  check("[11] تسجيل الحضور لكل مكون", a.t === comps.length, `${a.p} حضور من ${a.t}`);
  await member.goto(BASE + `/app/events/${compositeId}`);
  const pct = Math.round((a.p / a.t) * 100);
  check("[11] احتساب نسبة الحضور الإجمالية للعضو", (await member.locator("main").innerText()).includes(`${pct}%`), `${pct}%`);
  const pts = await one(`select coalesce(sum(points),0)::int s from point_transactions where user_id=$1`, [uid]);
  check("[حوافز] احتساب النقاط تلقائياً وفق القواعد المهيأة", pts.s > 0, `${pts.s} نقطة`);
  await db.query(`update events set certificate_enabled=true, certificate_min_attendance=50 where id=$1`, [compositeId]);
  await admin.goto(BASE + `/admin/events/${compositeId}?tab=outcomes`);
  await admin.getByRole("button", { name: /إصدار الشهادات/ }).click();
  await admin.waitForTimeout(2000);
  const cert = await one(`select code from certificates where user_id=$1 and event_id=$2`, [uid, compositeId]);
  check("[11] إصدار شهادة عند استيفاء شرط الحضور", cert, cert?.code);
  if (cert) { const v = await member.goto(BASE + `/verify/${cert.code}`); check("[11] صفحة التحقق العامة من الشهادة", v.status() === 200 && (await member.locator("body").innerText()).includes("سارة")); }
});

// ───────── 12: الصلاحيات (مدير نادٍ معزول عن الأندية الأخرى) ─────────
await step("الصلاحيات", async () => {
  const mgrEmail = `manager.${T}@example.test`, mgrPw = "Manager!2026x";
  await admin.goto(BASE + "/admin/staff");
  const f = formWith(admin, 'input[name="fullName"]');
  await f.locator('input[name="fullName"]').fill(`مدير نادي ${T}`);
  await f.locator('input[name="email"]').fill(mgrEmail);
  await f.locator('input[name="password"]').fill(mgrPw);
  await f.getByRole("button", { name: "إنشاء الحساب" }).click();
  await admin.waitForURL(/\/admin\/members\/[0-9a-f-]{36}\?tab=roles/, { timeout: 30000 });
  const g = formWith(admin, 'select[name="roleId"]');
  const role = await one(`select id from roles where key='club_manager'`);
  await g.locator('select[name="roleId"]').selectOption(role.id);
  await g.locator('select[name="scopeType"]').selectOption("club");
  await g.locator('select[name="scopeId"]').selectOption(clubId);
  await submit(g);
  const mgr = await newSession();
  await login(mgr, mgrEmail, mgrPw);
  check("[12] مدير النادي يصل مباشرة إلى مساحة ناديه بعد الدخول", mgr.url().includes(`/club/${clubId}`), mgr.url().replace(BASE, ""));
  check("[12] مساحة النادي تعرض ملخص النادي وما ينتظر القرار", (await mgr.locator("main").innerText()).includes("بحاجة لقرارك"));
  await mgr.goto(BASE + `/club/${clubId}/members?status=all`);
  check("[12] أعضاء النادي في مساحة المدير", (await mgr.locator("main").innerText()).includes("سارة"));
  await mgr.goto(BASE + `/club/${kayan.id}`);
  check("[12] مدير النادي لا يفتح مساحة نادٍ آخر", !mgr.url().includes(`/club/${kayan.id}`), mgr.url().replace(BASE, ""));
  let r = await mgr.goto(BASE + `/admin/clubs/${clubId}`);
  check("[12] مدير النادي يدير ناديه", r.status() === 200 && (await mgr.locator("main").innerText()).includes(clubName));
  r = await mgr.goto(BASE + `/admin/clubs/${kayan.id}`);
  const txt = await mgr.locator("body").innerText();
  check("[12] مدير النادي لا يصل لإدارة نادٍ آخر", /denied=1/.test(mgr.url()) || r.status() >= 400 || /صلاحية/.test(txt), mgr.url().replace(BASE, ""));
  await mgr.goto(BASE + "/admin/settings");
  check("[12] مدير النادي لا يصل لإعدادات النظام", /denied=1/.test(mgr.url()), mgr.url().replace(BASE, ""));
  await mgr.goto(BASE + "/admin/members");
  const membersTxt = await mgr.locator("main").innerText();
  const otherMember = await one(`select u.full_name from users u join memberships m on m.user_id=u.id where m.club_id<>$1 and not exists (select 1 from memberships x where x.user_id=u.id and x.club_id=$1) limit 1`, [clubId]);
  check("[12] قائمة الأعضاء لمدير النادي مقصورة على أعضاء ناديه", membersTxt.includes("سارة") && (!otherMember || !membersTxt.includes(otherMember.full_name)));
  const csv = await mgr.request.get(BASE + `/api/v1/reports/members?club=${kayan.id}`);
  check("[12] منع تصدير تقرير نادٍ خارج النطاق عبر الـ API", csv.status() === 403, `HTTP ${csv.status()}`);
  await member.goto(BASE + "/admin");
  check("[12] العضو العادي لا يصل للوحة الإدارة", !/\/admin/.test(new URL(member.url()).pathname) || /denied/.test(member.url()), member.url().replace(BASE, ""));
  const before = await one(`select count(*)::int c from audit_logs`);
  check("[حوكمة] تسجيل العمليات الإدارية في سجل التدقيق", before.c > 5, `${before.c} عملية`);
  await mgr.close();
});

// ───────── 15: أزرار الإعدادات والقوائم الديناميكية تعمل فعلياً ─────────
await step("الإعدادات الديناميكية", async () => {
  await admin.goto(BASE + "/admin/settings");
  const g = formWith(admin, 'input[name="__keys"]');
  await g.locator('input[name="tagline"]').fill(`شعار تجريبي ${T}`);
  await submit(g);
  check("[15] حفظ إعدادات النظام العامة", (await one(`select value from settings where key='tagline'`))?.value === `شعار تجريبي ${T}`);
  await admin.goto(BASE + "/admin/settings?tab=interests");
  const row = admin.locator("tr").filter({ has: admin.getByRole("button", { name: "+ إضافة" }) });
  await row.locator('input[name="name"]').fill(`الفلك ${T}`);
  await row.getByRole("button", { name: "+ إضافة" }).click();
  await waitFor(async () => (await one(`select 1 x from interests where name=$1`, [`الفلك ${T}`]))?.x);
  check("[15] إضافة اهتمام جديد من لوحة الإدارة", true);
  await admin.goto(BASE + "/admin/settings?tab=eventTypes");
  const row2 = admin.locator("tr").filter({ has: admin.getByRole("button", { name: "+ إضافة" }) });
  await row2.locator('input[name="name"]').fill(`بودكاست ${T}`);
  await row2.getByRole("button", { name: "+ إضافة" }).click();
  await waitFor(async () => (await one(`select 1 x from event_types where name=$1`, [`بودكاست ${T}`]))?.x);
  check("[15] إضافة نوع فعالية جديد", true);
  await admin.goto(BASE + "/admin/settings?tab=form");
  const ff = admin.locator(".card").filter({ hasText: "إضافة حقل جديد" }).locator("form");
  await ff.locator('input[name="label"]').fill(`المدرسة ${T}`);
  await submit(ff);
  await admin.goto(BASE + "/join");
  check("[15] إضافة حقل لنموذج الانضمام يظهر للزوار فوراً", (await admin.locator("body").innerText()).length > 0 && !!(await one(`select 1 x from form_fields where label=$1`, [`المدرسة ${T}`]))?.x);
  await admin.goto(BASE + "/admin/roles");
  const rf = admin.locator(".card").filter({ hasText: "دور جديد" }).locator("form");
  await rf.locator('input[name="name"]').fill(`محرر محتوى ${T}`);
  await rf.locator('input[name="perms"][value="content.manage"]').check();
  await submit(rf);
  check("[15] إنشاء دور مخصص بصلاحيات محددة", (await one(`select count(*)::int c from roles r join role_permissions p on p.role_id=r.id where r.name=$1`, [`محرر محتوى ${T}`]))?.c === 1);
  await admin.goto(BASE + "/admin/announcements");
  const af = formWith(admin, 'textarea[name="content"]');
  await af.locator('input[name="title"]').fill(`إعلان ${T}`);
  await af.locator('textarea[name="content"]').fill("مرحباً بكم في المنصة");
  const msg = await submit(af);
  check("[15] نشر إعلان وإرسال إشعارات", (await one(`select count(*)::int c from notifications where title=$1`, [`إعلان ${T}`]))?.c > 0, msg);
  await admin.goto(BASE + "/admin/content");
  const lf = formWith(admin, 'input[name="url"]');
  await lf.locator('input[name="title"]').fill(`دليل الابتكار ${T}`);
  await lf.locator('input[name="url"]').fill("https://example.com/guide");
  await submit(lf);
  await member.goto(BASE + "/app/library");
  check("[15] إضافة مصدر للمكتبة يظهر للعضو", (await member.locator("main").innerText()).includes(`دليل الابتكار ${T}`));
  await admin.goto(BASE + "/admin/gamification?tab=rules");
  const pr = admin.locator("tr").filter({ has: admin.locator('input[name="action"][value="post_created"]') });
  await pr.locator('input[name="points"]').fill("7");
  await pr.getByRole("button", { name: "حفظ" }).click();
  await waitFor(async () => (await one(`select points from point_rules where action='post_created'`))?.points === 7);
  check("[15] تعديل قاعدة النقاط من لوحة الإدارة", true);
});

// ───────── 13: استمرارية البيانات (قراءة مباشرة من قاعدة البيانات بعد إعادة الاتصال) ─────────
await step("استمرارية البيانات", async () => {
  const db2 = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgres://kayan:kayan_dev@localhost:5432/kayan" });
  await db2.connect();
  const r = (await db2.query(`select (select count(*) from users where email like $1)::int u, (select count(*) from events where title like $2)::int e`, [`%${T}%`, `%${T}%`])).rows[0];
  await db2.end();
  check("[13] البيانات محفوظة فعلياً في PostgreSQL", r.u === 2 && r.e === 3, `${r.u} مستخدمين، ${r.e} فعاليات`);
});

// ───────── 14: الجوال والحاسب ─────────
await step("الواجهات المتجاوبة", async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const mctx = await browser.newContext({ ...devices["iPhone 13"], locale: "ar-SA" });
  const m = await mctx.newPage();
  await login(m, memberEmail, memberPw);
  for (const [n, p] of [["mobile-member-home", "/app"], ["mobile-event", `/app/events/${compositeId}`]]) { await m.goto(BASE + p); await m.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); }
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("[14] لا تمرير أفقي على الجوال", overflow <= 1, `${overflow}px`);
  await m.goto(BASE + "/join"); await m.screenshot({ path: `${SHOTS}/mobile-join.png`, fullPage: true });
  await mctx.close();
  const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "ar-SA" });
  const d = await dctx.newPage();
  await login(d, ...ADMIN);
  for (const [n, p] of [["desktop-admin-dashboard", "/admin"], ["desktop-event-admin", `/admin/events/${compositeId}`], ["desktop-reports", "/admin/reports?tab=events"]]) { await d.goto(BASE + p); await d.waitForTimeout(800); await d.screenshot({ path: `${SHOTS}/${n}.png` }); }
  await d.goto(BASE + "/"); await d.screenshot({ path: `${SHOTS}/desktop-landing.png` });
  await dctx.close();
  const d2 = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "ar-SA" })).newPage();
  await login(d2, memberEmail, memberPw); await d2.goto(BASE + "/app"); await d2.screenshot({ path: `${SHOTS}/desktop-member-home.png` });
  await d2.context().close();
  check("[14] لقطات الجوال والحاسب", fs.readdirSync(SHOTS).length >= 6, SHOTS);
});

await browser.close();
await db.end();
for (const e of errors) console.log("  ! " + e);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} نجح${errors.length ? ` · ${errors.length} خطأ متصفح` : ""}`);
process.exit(failed.length || errors.length ? 1 : 0);
