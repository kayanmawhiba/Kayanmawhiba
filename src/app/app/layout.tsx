import { and, eq, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { unreadCount } from "@/server/services/notifications";
import { spacesFor } from "@/server/services/club-workspace";
import { db, schema } from "@/server/db";
import { MemberShell } from "@/components/member/shell";
import type { MemberNavItem } from "@/components/member/nav";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [access, unread, children_, inv, club] = await Promise.all([
    getAccess(user.id), unreadCount(user.id),
    db.select({ id: schema.guardians.id }).from(schema.guardians).where(eq(schema.guardians.guardianUserId, user.id)).limit(1),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.groupMembers).where(and(eq(schema.groupMembers.userId, user.id), eq(schema.groupMembers.status, "invited"))),
    db.select({ name: schema.clubs.name, kind: schema.clubs.kind }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId))
      .where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.status, "active"))).orderBy(sql`${schema.clubs.kind} = 'club' desc`, schema.clubs.sortOrder).limit(1),
  ]);
  const invites = inv[0]?.c ?? 0;
  const items: MemberNavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "House", exact: true },
    { href: "/app/clubs", label: "مجتمعاتي وأنديتي", icon: "Building" },
    { href: "/app/specializations", label: "مجالات التخصص", icon: "Shapes" },
    { href: "/app/events", label: "الفعاليات", icon: "CalendarDays" },
    { href: "/app/groups", label: "مجموعاتي", icon: "UsersRound", badge: invites },
    { href: "/app/posts", label: "مشاركاتي", icon: "MessagesSquare" },
    { href: "/app/library", label: "مكتبتي", icon: "LibraryBig" },
    { href: "/app/achievements", label: "إنجازاتي", icon: "Trophy" },
    { href: "/app/diagnostic", label: "ملفي التشخيصي", icon: "Compass" },
    { href: "/app/profile", label: "ملفي الشخصي", icon: "UserRound" },
    ...(children_.length ? [{ href: "/app/children", label: "أبنائي", icon: "Baby" } as MemberNavItem] : []),
  ];
  const mobileItems: MemberNavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "House", exact: true },
    { href: "/app/events", label: "الفعاليات", icon: "CalendarDays" },
    { href: "/app/specializations", label: "مجالاتي", icon: "Shapes" },
    { href: "/app/achievements", label: "إنجازاتي", icon: "Trophy" },
    { href: "/app/profile", label: "ملفي", icon: "UserRound" },
  ];
  const spaces = access.isStaff ? await spacesFor(access, "app") : undefined;
  const subtitle = children_.length && !club[0] ? "ولي أمر" : club[0] ? `عضو ${club[0].name}` : "عضو في المنصة";
  return <MemberShell user={user} unread={unread} invites={invites} subtitle={subtitle} items={items} mobileItems={mobileItems} spaces={spaces}>{children}</MemberShell>;
}
