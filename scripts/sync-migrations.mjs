// ينسخ ترحيلات Drizzle الجديدة (drizzle/*.sql) إلى netlify/database/migrations
// حيث يطبّقها Netlify تلقائياً عند كل نشر. لا تعدّل ترحيلاً سبق تطبيقه أبداً — أنشئ ترحيلاً جديداً.
import fs from "node:fs";
const src = "drizzle", dst = "netlify/database/migrations";
fs.mkdirSync(dst, { recursive: true });
for (const f of fs.readdirSync(src).filter((f) => f.endsWith(".sql")).sort()) {
  if (!fs.existsSync(`${dst}/${f}`)) { fs.copyFileSync(`${src}/${f}`, `${dst}/${f}`); console.log("+ " + f); }
}
