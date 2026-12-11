import { ageFrom } from "@/lib/utils";
import { TARGET_GENDER } from "@/lib/labels";

export type Audience = { gender: "male" | "female" | "both"; minAge: number | null; maxAge: number | null };
export type ProfileLike = { gender: "male" | "female" | null; birthDate: string | null } | null;

/** فحص أهلية عضو لجمهور مستهدف (نادٍ أو فعالية) — الجنس والعمر خصائص للجمهور وليست أنواعاً للأندية */
export function checkAudience(profile: ProfileLike, a: Audience, at = new Date()): { ok: boolean; reason?: string } {
  if (a.gender !== "both") {
    if (!profile?.gender) return { ok: false, reason: "يرجى استكمال بيانات الجنس في ملفك الشخصي" };
    if (profile.gender !== a.gender) return { ok: false, reason: `مخصص لفئة: ${TARGET_GENDER[a.gender]}` };
  }
  if (a.minAge != null || a.maxAge != null) {
    const age = ageFrom(profile?.birthDate ?? null, at);
    if (age == null) return { ok: false, reason: "يرجى استكمال تاريخ الميلاد في ملفك الشخصي" };
    if (a.minAge != null && age < a.minAge) return { ok: false, reason: `العمر الأدنى ${a.minAge} سنة` };
    if (a.maxAge != null && age > a.maxAge) return { ok: false, reason: `العمر الأعلى ${a.maxAge} سنة` };
  }
  return { ok: true };
}

export function audienceLabel(a: Audience) {
  const parts = [TARGET_GENDER[a.gender]];
  if (a.minAge != null && a.maxAge != null) parts.push(`${a.minAge}–${a.maxAge} سنة`);
  else if (a.minAge != null) parts.push(`${a.minAge} سنة فأكثر`);
  else if (a.maxAge != null) parts.push(`حتى ${a.maxAge} سنة`);
  else parts.push("جميع الأعمار");
  return parts.join(" · ");
}
