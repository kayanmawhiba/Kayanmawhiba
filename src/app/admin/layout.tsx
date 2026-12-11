import { requireStaff } from "@/server/rbac";
import { unreadCount } from "@/server/services/notifications";
import { spacesFor } from "@/server/services/club-workspace";
import { Shell, type NavItem } from "@/components/shell";
import type { Permission } from "@/server/permissions";

const NAV: (NavItem & { perm: Permission })[] = [
  { href: "/admin", label: "لوحة المؤشرات", icon: "LayoutDashboard", exact: true, perm: "dashboard.view", section: "عام" },
  { href: "/admin/applications", label: "طلبات العضوية", icon: "ClipboardList", perm: "applications.view", section: "العضويات" },
  { href: "/admin/members", label: "الأعضاء", icon: "Users", perm: "members.view", section: "العضويات" },
  { href: "/admin/clubs", label: "الأندية والمجتمعات", icon: "Building", perm: "clubs.members", section: "الهيكل" },
  { href: "/admin/specializations", label: "المجالات التخصصية", icon: "Shapes", perm: "specializations.manage", section: "الهيكل" },
  { href: "/admin/groups", label: "المجموعات والفرق", icon: "UsersRound", perm: "groups.manage", section: "الهيكل" },
  { href: "/admin/events", label: "الفعاليات", icon: "CalendarDays", perm: "events.attendance", section: "الأنشطة" },
  { href: "/admin/diagnostics", label: "الاختبارات التشخيصية", icon: "Compass", perm: "diagnostics.view_results", section: "الأنشطة" },
  { href: "/admin/content", label: "المحتوى والمكتبة", icon: "LibraryBig", perm: "content.manage", section: "المحتوى" },
  { href: "/admin/announcements", label: "الإعلانات والإشعارات", icon: "Megaphone", perm: "announcements.manage", section: "المحتوى" },
  { href: "/admin/moderation", label: "الإشراف على المحتوى", icon: "ShieldExclamationPoint", perm: "moderation.manage", section: "المحتوى" },
  { href: "/admin/gamification", label: "الإنجازات والشهادات", icon: "Trophy", perm: "gamification.manage", section: "التحفيز" },
  { href: "/admin/staff", label: "المشرفون والمدربون", icon: "UserCog", perm: "staff.manage", section: "الإدارة" },
  { href: "/admin/reports", label: "التقارير والتحليلات", icon: "ChartColumn", perm: "reports.view", section: "الإدارة" },
  { href: "/admin/settings", label: "إعدادات النظام", icon: "Settings", perm: "settings.manage", section: "الإدارة" },
  { href: "/admin/roles", label: "الأدوار والصلاحيات", icon: "KeyRound", perm: "roles.manage", section: "الإدارة" },
  { href: "/admin/privacy", label: "طلبات البيانات", icon: "Lock", perm: "privacy.manage", section: "الإدارة" },
  { href: "/admin/audit", label: "سجل العمليات", icon: "FileClock", perm: "audit.view", section: "الإدارة" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, access } = await requireStaff();
  const [unread, spaces] = await Promise.all([unreadCount(user.id), spacesFor(access, "admin")]);
  const items = NAV.filter((n) => access.any(n.perm));
  return <Shell items={items} user={user} unread={unread} spaces={spaces} title="لوحة الإدارة" switchTo={{ href: "/app", label: "واجهة العضو" }}>{children}</Shell>;
}
