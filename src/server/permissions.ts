/**
 * فهرس الصلاحيات. مفاتيح الصلاحيات مرتبطة بالشفرة (لأنها تحمي وظائف برمجية)،
 * أما الأدوار وما تملكه من صلاحيات فتُدار بالكامل من لوحة الإدارة.
 */
export const PERMISSIONS = {
  "dashboard.view": { name: "عرض لوحة المؤشرات", group: "عام" },
  "applications.view": { name: "عرض طلبات العضوية", group: "العضويات" },
  "applications.review": { name: "مراجعة الطلبات واتخاذ القرار", group: "العضويات" },
  "members.view": { name: "عرض الأعضاء", group: "العضويات" },
  "members.manage": { name: "إدارة الأعضاء وتعليق الحسابات", group: "العضويات" },
  "clubs.manage": { name: "إنشاء وتعديل الأندية والمجتمعات", group: "الأندية" },
  "clubs.members": { name: "إدارة عضويات النادي", group: "الأندية" },
  "specializations.manage": { name: "إدارة المجالات التخصصية", group: "الأندية" },
  "groups.manage": { name: "إدارة المجموعات والفرق", group: "الأندية" },
  "events.manage": { name: "إنشاء وتعديل الفعاليات", group: "الفعاليات" },
  "events.attendance": { name: "تسجيل الحضور وإدارة التسجيلات", group: "الفعاليات" },
  "diagnostics.manage": { name: "إدارة الاختبارات التشخيصية", group: "التشخيص" },
  "diagnostics.view_results": { name: "عرض النتائج التشخيصية", group: "التشخيص" },
  "content.manage": { name: "إدارة المكتبة والمحتوى", group: "المحتوى" },
  "announcements.manage": { name: "نشر الإعلانات والإشعارات", group: "المحتوى" },
  "moderation.manage": { name: "الإشراف على المحتوى والبلاغات", group: "المحتوى" },
  "gamification.manage": { name: "إدارة النقاط والشارات والشهادات", group: "التحفيز" },
  "staff.manage": { name: "إدارة المشرفين والمدربين", group: "الإدارة" },
  "roles.manage": { name: "إدارة الأدوار والصلاحيات", group: "الإدارة" },
  "reports.view": { name: "عرض التقارير والتحليلات", group: "الإدارة" },
  "settings.manage": { name: "إعدادات النظام والقوائم", group: "الإدارة" },
  "audit.view": { name: "عرض سجل العمليات", group: "الإدارة" },
  "privacy.manage": { name: "معالجة طلبات البيانات الشخصية", group: "الإدارة" },
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

/** الأدوار الأساسية الافتراضية (تُنشأ في البذر، ويمكن تعديل صلاحياتها لاحقاً) */
export const DEFAULT_ROLES: {
  key: string; name: string; scope: "platform" | "club" | "specialization" | "group" | "event";
  description: string; permissions: Permission[] | "*";
}[] = [
  { key: "system_admin", name: "مدير النظام", scope: "platform", description: "صلاحيات كاملة على المنصة والإعدادات التقنية", permissions: "*" },
  {
    key: "platform_admin", name: "مدير المنصة", scope: "platform", description: "إدارة تشغيل المنصة بالكامل عدا الأدوار",
    permissions: ALL_PERMISSIONS.filter((p) => p !== "roles.manage" && p !== "audit.view"),
  },
  {
    key: "club_manager", name: "مدير النادي", scope: "club", description: "إدارة نادٍ محدد ومجالاته ومجموعاته وفعالياته",
    permissions: ["dashboard.view", "applications.view", "applications.review", "members.view", "clubs.manage", "clubs.members", "specializations.manage",
      "groups.manage", "events.manage", "events.attendance", "diagnostics.view_results", "content.manage", "announcements.manage",
      "moderation.manage", "reports.view"],
  },
  {
    key: "specialization_supervisor", name: "مشرف المجال", scope: "specialization", description: "الإشراف على مجال تخصصي ومجموعاته",
    permissions: ["dashboard.view", "members.view", "groups.manage", "events.manage", "events.attendance", "diagnostics.view_results",
      "content.manage", "announcements.manage", "moderation.manage"],
  },
  {
    key: "group_leader", name: "قائد المجموعة", scope: "group", description: "قيادة مجموعة ونشر إعلاناتها",
    permissions: ["announcements.manage", "moderation.manage"],
  },
  {
    key: "trainer", name: "مدرب / مقدم فعالية", scope: "event", description: "تقديم الفعاليات وتسجيل الحضور",
    permissions: ["events.attendance", "content.manage"],
  },
  { key: "member", name: "عضو", scope: "platform", description: "عضو في المنصة", permissions: [] },
  { key: "guardian", name: "ولي أمر", scope: "platform", description: "متابعة حساب الابن/الابنة القاصر", permissions: [] },
];
