import type { NavItem } from "@/components/shell";
import type { Permission } from "@/server/permissions";

/** أقسام لوحة الإدارة وصلاحية كل قسم (مشتركة بين القائمة وتحديد نقطة الدخول) */
export const ADMIN_NAV: (NavItem & { perm: Permission })[] = [
  { href: "/admin", label: "لوحة المؤشرات", icon: "LayoutDashboard", exact: true, perm: "dashboard.view", section: "عام" },
  { href: "/admin/members", label: "إدارة الأعضاء", icon: "Users", perm: "members.view", section: "العضويات" },
  { href: "/admin/applications", label: "طلبات العضوية", icon: "ClipboardList", perm: "applications.view", section: "العضويات" },
  { href: "/admin/clubs", label: "إدارة المجتمعات", icon: "Building", perm: "clubs.members", section: "الهيكل" },
  { href: "/admin/specializations", label: "مجموعات الاهتمام", icon: "Shapes", perm: "specializations.manage", section: "الهيكل" },
  { href: "/admin/interests", label: "مجالات الاهتمام", icon: "Compass", perm: "settings.manage", section: "الهيكل" },
  { href: "/admin/groups", label: "فرق العمل", icon: "UsersRound", perm: "groups.manage", section: "الهيكل" },
  { href: "/admin/events", label: "إدارة الفعاليات", icon: "CalendarDays", perm: "events.attendance", section: "الأنشطة" },
  { href: "/admin/projects", label: "إدارة المشروعات", icon: "Rocket", perm: "projects.manage", section: "الأنشطة" },
  { href: "/admin/plans", label: "الخطط والتقويم", icon: "CalendarRange", perm: "plans.manage", section: "الأنشطة" },
  { href: "/admin/diagnostics", label: "الاختبارات التشخيصية", icon: "ScanSearch", perm: "diagnostics.view_results", section: "الأنشطة" },
  { href: "/admin/content", label: "إدارة المكتبة", icon: "LibraryBig", perm: "content.manage", section: "المحتوى والتحفيز" },
  { href: "/admin/gamification", label: "الإنجازات والشهادات", icon: "Trophy", perm: "gamification.manage", section: "المحتوى والتحفيز" },
  { href: "/admin/announcements", label: "الإشعارات والإعلانات", icon: "Megaphone", perm: "announcements.manage", section: "المحتوى والتحفيز" },
  { href: "/admin/moderation", label: "الإشراف على المحتوى", icon: "ShieldExclamationPoint", perm: "moderation.manage", section: "المحتوى والتحفيز" },
  { href: "/admin/reports", label: "التقارير والتحليلات", icon: "ChartColumn", perm: "reports.view", section: "الإدارة" },
  { href: "/admin/roles", label: "الصلاحيات والأدوار", icon: "KeyRound", perm: "roles.manage", section: "الإدارة" },
  { href: "/admin/staff", label: "المستخدمون والمشرفون", icon: "UserCog", perm: "staff.manage", section: "الإدارة" },
  { href: "/admin/settings", label: "إعدادات النظام", icon: "Settings", perm: "settings.manage", section: "الإدارة" },
  { href: "/admin/privacy", label: "طلبات البيانات", icon: "Lock", perm: "privacy.manage", section: "الإدارة" },
  { href: "/admin/audit", label: "سجل العمليات", icon: "FileClock", perm: "audit.view", section: "الإدارة" },
];

/** أول قسم إداري يملك المستخدم صلاحيته، أو null إن لم يملك أياً منها */
export function adminEntry(access: { any(p: Permission): boolean }): string | null {
  return ADMIN_NAV.find((n) => access.any(n.perm))?.href ?? null;
}
