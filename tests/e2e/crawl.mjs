// يزور قائمة صفحات بعد تسجيل الدخول ويبلغ عن أي خطأ (حالة HTTP، أخطاء الخادم، أخطاء المتصفح)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE ?? "http://localhost:3000";
const [email, password, ...pages] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror ${page.url()}: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") errors.push(`console ${page.url()}: ${m.text().slice(0, 200)}`); });
await page.goto(BASE + "/login");
await page.fill('input[name="email"]', email);
await page.fill('input[name="password"]', password);
await Promise.all([page.waitForURL(/\/(app|admin|club)/), page.click('button[type="submit"]')]);
let bad = 0;
for (const p of pages) {
  const r = await page.goto(BASE + p);
  const txt = await page.locator("body").innerText();
  const failed = r.status() >= 400 || /Application error|Unhandled Runtime Error|حدث خطأ غير متوقع/.test(txt);
  if (failed) bad++;
  console.log(`${failed ? "✗" : "✓"} ${r.status()} ${p}`);
}
for (const e of errors) console.log("  ! " + e);
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
