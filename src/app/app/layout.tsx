import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { unreadCount } from "@/server/services/notifications";
import { spacesFor } from "@/server/services/club-workspace";
import { Shell, type NavItem } from "@/components/shell";
import { db, schema } from "@/server/db";
import { eq } from "drizzle-orm";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [access, unread, children_] = await Promise.all([
    getAccess(user.id), unreadCount(user.id),
    db.select({ id: schema.guardians.id }).from(schema.guardians).where(eq(schema.guardians.guardianUserId, user.id)).limit(1),
  ]);
  const items: NavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "House", exact: true },
    { href: "/app/clubs", label: "مجتمعاتي وأنديتي", icon: "Building" },
    { href: "/app/specializations", label: "مجالاتي التخصصية", icon: "Shapes" },
    { href: "/app/events", label: "الفعاليات", icon: "CalendarDays" },
    { href: "/app/groups", label: "مجموعاتي", icon: "UsersRound" },
    { href: "/app/posts", label: "مشاركاتي", icon: "MessagesSquare" },
    { href: "/app/library", label: "مكتبتي", icon: "LibraryBig" },
    { href: "/app/achievements", label: "إنجازاتي", icon: "Trophy" },
    { href: "/app/diagnostic", label: "ملفي التشخيصي", icon: "Compass" },
    { href: "/app/profile", label: "ملفي الشخصي", icon: "UserRound" },
    ...(children_.length ? [{ href: "/app/children", label: "أبنائي", icon: "Baby" } as NavItem] : []),
  ];
  const spaces = access.isStaff ? await spacesFor(access, "app") : undefined;
  const firstStaff = spaces?.find((s) => !s.current);
  return (
    <Shell items={items} user={user} unread={unread} spaces={spaces} switchTo={firstStaff ? { href: firstStaff.href, label: firstStaff.label, admin: true } : undefined}>
      {children}
    </Shell>
  );
}
