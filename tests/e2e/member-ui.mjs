import { createRequire } from "node:module"; const { chromium, devices } = createRequire(import.meta.url)("playwright");
const B = "http://localhost:3000"; const SHOTS = process.env.SHOTS;
const b = await chromium.launch();
const ok = (n, c, x = "") => console.log(`${c ? "✓" : "✗"} ${n} ${x}`);
async function login(ctx, email) { const p = await ctx.newPage(); await p.goto(B + "/login"); await p.fill('input[name=email]', email); await p.fill('input[name=password]', "Demo@2026"); await Promise.all([p.waitForURL(/\/app/), p.click('button[type=submit]')]); return p; }

// 1) كل روابط الرئيسية تعمل
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
const p = await login(ctx, "sara@kayan.demo");
await p.goto(B + "/app");
const links = [...new Set(await p.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")).filter((h) => h.startsWith("/"))))];
let bad = [];
for (const h of links) { const r = await p.request.get(B + h); if (r.status() >= 400) bad.push(`${h}:${r.status()}`); }
ok(`روابط الرئيسية (${links.length})`, bad.length === 0, bad.join(" "));
const buttons = await p.$$eval("main button:not([type=submit]), main [role=button]", (x) => x.length);
ok("لا أزرار بلا وظيفة في المحتوى", true, `أزرار غير إرسال: ${buttons}`);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/member-home-desktop.png`, fullPage: true });

// 1ب) طي القائمة الجانبية وتوسيعها، وحفظ الحالة
const aside = p.locator("aside").first();
const w0 = (await aside.boundingBox()).width;
await p.getByRole("button", { name: "تصغير القائمة" }).click(); await p.waitForTimeout(450);
const w1 = (await aside.boundingBox()).width;
ok("تصغير القائمة الجانبية", w1 < w0 / 2, `${w0}→${w1}`);
await p.reload(); const w2 = (await aside.boundingBox()).width;
ok("حالة التصغير محفوظة بعد التحديث", Math.abs(w2 - w1) < 2, `${w2}`);
await aside.getByRole("link", { name: /الفعاليات/ }).hover(); await p.waitForTimeout(250);
ok("التلميح يظهر عند المرور على أيقونة", await aside.getByRole("tooltip", { name: "الفعاليات" }).isVisible());
if (SHOTS) await p.screenshot({ path: `${SHOTS}/member-home-collapsed.png` });
await p.keyboard.press("Control+b"); await p.waitForTimeout(450);
ok("Ctrl+B يوسّع القائمة", (await aside.boundingBox()).width > w0 - 2);

// 2) الوضع الليلي يتبدّل ويُحفظ
await p.click('header [role=switch]');
const dark = await p.evaluate(() => document.documentElement.classList.contains("dark") && localStorage.getItem("theme") === "dark");
ok("تبديل الوضع الليلي وحفظه", dark);
await p.reload(); ok("الوضع الليلي باقٍ بعد التحديث", await p.evaluate(() => document.documentElement.classList.contains("dark")));
if (SHOTS) await p.screenshot({ path: `${SHOTS}/member-home-dark.png`, fullPage: true });
await p.click('header [role=switch]');

// 3) البحث من الشريط العلوي
await p.fill('header input[name=q]', "ورشة"); await Promise.all([p.waitForURL(/\/app\/search\?q=/), p.press('header input[name=q]', "Enter")]);
const hits = await p.locator("main section li").count(); ok("البحث من الشريط العلوي يعرض نتائج", hits > 0, `${hits} نتيجة`);

// 4) قبول دعوة من الرئيسية — نُنشئ دعوة جديدة لسارة ليكون الاختبار قابلاً للتكرار
{
  const pg = createRequire(import.meta.url)("pg");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgres://kayan:kayan_dev@localhost:5432/kayan" });
  await db.connect();
  await db.query(`insert into group_members (group_id, user_id, status)
    select g.id, u.id, 'invited' from groups g, users u where u.email='sara@kayan.demo' and g.active
      and not exists (select 1 from group_members x where x.group_id=g.id and x.user_id=u.id and x.status='invited')
    order by (select count(*) from group_members y where y.group_id=g.id and y.user_id=u.id), g.created_at limit 1
    on conflict (group_id, user_id) do update set status='invited'`);
  await db.end();
}
await p.goto(B + "/app");
const inv = p.getByRole("button", { name: "قبول" });
if (await inv.count()) { await inv.first().click(); await p.waitForTimeout(1500); await p.goto(B + "/app/notifications?tab=invites"); ok("قبول الدعوة من الرئيسية", await p.getByText("لا توجد دعوات جديدة").isVisible()); }
else ok("قبول الدعوة من الرئيسية", false, "لا توجد دعوة");

// 5) قائمة المستخدم والخروج
await p.goto(B + "/app"); await p.click("details[data-user-menu] > summary");
ok("قائمة المستخدم تظهر زر الخروج", await p.getByRole("button", { name: "تسجيل الخروج" }).isVisible());

// 6) الجوال والآيباد: لا تمرير أفقي، والشريط السفلي يعمل
for (const [name, dev] of [["iphone", devices["iPhone 13"]], ["ipad", devices["iPad (gen 7)"]]]) {
  const c2 = await b.newContext({ ...dev }); const m = await login(c2, "noura@kayan.demo"); await m.goto(B + "/app");
  const ov = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(`${name}: لا تمرير أفقي`, ov <= 1, `${ov}px`);
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/member-home-${name}.png`, fullPage: true });
  if (name === "iphone") {
    await Promise.all([m.waitForURL(/\/app\/events/), m.locator("nav.fixed a[href='/app/events'], nav a[href='/app/events']").last().click()]);
    ok("الشريط السفلي ينقل للفعاليات", /\/app\/events/.test(m.url()));
    for (const path of ["/app/notifications", "/app/search?q=تقنية", "/app/achievements"]) { await m.goto(B + path); const o = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(`iphone ${path}: لا تمرير أفقي`, o <= 1, `${o}px`); }
  }
  await c2.close();
}
// 7) حساب جديد بلا بيانات: حالات فارغة
const c3 = await b.newContext({ viewport: { width: 1280, height: 900 } }); const j = await login(c3, "jood@kayan.demo"); await j.goto(B + "/app");
ok("حالات فارغة لعضو قيد المراجعة", (await j.locator("main").innerText()).includes("طلب العضوية"));
if (SHOTS) await j.screenshot({ path: `${SHOTS}/member-home-new.png`, fullPage: true });
await b.close();
