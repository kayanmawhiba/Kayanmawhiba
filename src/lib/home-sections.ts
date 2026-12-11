/** أقسام الصفحة الرئيسية للعضو: ترتيبها وتفعيلها يُدار من «إعدادات النظام ← الصفحة الرئيسية» */
export const HOME_SECTIONS = [
  { key: "todo", label: "مطلوب منك الآن", hint: "طلب العضوية والدعوات والتكليفات التي تنتظر رد العضو" },
  { key: "community", label: "قسم المجتمع", hint: "بطاقتا مجتمع الموهوبين ومجتمع الواعدين مع إبراز مجتمع العضو" },
  { key: "interests", label: "مجالات اهتماماتي", hint: "المجالات التي يميل إليها العضو أو اكتُشفت من التشخيص" },
  { key: "groups", label: "مجموعات اهتماماتي", hint: "يظهر فقط لأعضاء المجتمعات التي تتيح مجموعات الاهتمام" },
  { key: "events", label: "الفعاليات القادمة", hint: "المسجل بها، والمرتبطة بمجموعاته، والمقترحة له" },
  { key: "projects", label: "مشروعاتي", hint: "المشروعات النشطة والمكتملة والمهام المطلوبة" },
  { key: "achievements", label: "إنجازاتي", hint: "النقاط والشارات والشهادات وآخر إنجاز" },
  { key: "leaderboard", label: "لوحة المتصدرين", hint: "يظهر إذا كانت لوحة المتصدرين مفعّلة" },
  { key: "updates", label: "آخر المستجدات", hint: "إعلانات ومنشورات النادي والمجتمع والمجموعات" },
] as const;
export type HomeSectionKey = (typeof HOME_SECTIONS)[number]["key"];
export type HomeSectionPref = { key: HomeSectionKey; enabled: boolean };
export const HOME_SECTIONS_SETTING = "member_home_sections";

/** يدمج الإعداد المحفوظ مع القائمة الافتراضية (الأقسام الجديدة تُضاف في آخر الترتيب مفعّلة) */
export function resolveHomeSections(saved: unknown): HomeSectionPref[] {
  const known = new Set<string>(HOME_SECTIONS.map((s) => s.key));
  const list = Array.isArray(saved) ? (saved as HomeSectionPref[]).filter((x) => x && known.has(x.key)) : [];
  const seen = new Set(list.map((x) => x.key));
  return [...list.map((x) => ({ key: x.key, enabled: x.enabled !== false })), ...HOME_SECTIONS.filter((s) => !seen.has(s.key)).map((s) => ({ key: s.key, enabled: true }))];
}
