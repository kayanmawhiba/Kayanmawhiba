import { eq } from "drizzle-orm";
import { cache } from "react";
import { db, schema } from "../db";

/** القيم الافتراضية — كلها قابلة للتعديل من لوحة الإدارة (جدول settings) */
export const SETTING_DEFAULTS = {
  platform_name: "نادي كيان موهبة الافتراضي",
  org_name: "جمعية كيان موهبة",
  tagline: "مجتمع رقمي لاكتشاف المواهب وتنميتها ورعايتها",
  registration_open: true,
  guardian_required_under: 18,
  min_registration_age: 6,
  require_diagnostic_after_apply: true,
  minor_age: 18,
  minor_posts_require_moderation: true,
  leaderboard_enabled: true,
  leaderboard_size: 10,
  terms_text: "باستخدامك المنصة فإنك توافق على الالتزام بقيم الاحترام والأمانة وأنظمة المملكة العربية السعودية ذات العلاقة.",
  privacy_text: "تلتزم الجمعية بحماية البيانات الشخصية وفق نظام حماية البيانات الشخصية في المملكة العربية السعودية، ولا تُستخدم البيانات إلا لأغراض اكتشاف المواهب ورعايتها، ولا تُشارك مع أي طرف ثالث دون موافقة.",
  terms_version: "1",
  max_upload_mb: 5,
  contact_email: "info@kayan.org.sa",
  // نص التذييل المعتمد: {year} = السنة الحالية، {org} = اسم الجمعية
  footer_text: "جميع الحقوق محفوظة © {year} {org}",
  footer_note: "",
} as const;
export type SettingKey = keyof typeof SETTING_DEFAULTS;
export type Settings = { -readonly [K in SettingKey]: (typeof SETTING_DEFAULTS)[K] extends boolean ? boolean : (typeof SETTING_DEFAULTS)[K] extends number ? number : string };

export const getSettings = cache(async (): Promise<Settings> => {
  const rows = await db.select().from(schema.settings);
  const out: Record<string, unknown> = { ...SETTING_DEFAULTS };
  for (const r of rows) out[r.key] = r.value;
  return out as Settings;
});

export async function setSetting(key: string, value: unknown) {
  await db.insert(schema.settings).values({ key, value }).onConflictDoUpdate({
    target: schema.settings.key, set: { value, updatedAt: new Date() },
  });
}
export async function deleteSetting(key: string) {
  await db.delete(schema.settings).where(eq(schema.settings.key, key));
}
