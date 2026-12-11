import { cookies } from "next/headers";
import { and, eq, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { unreadCount } from "@/server/services/notifications";
import { spacesFor } from "@/server/services/club-workspace";
import { db, schema } from "@/server/db";
import { MemberShell } from "@/components/member/shell";
import type { MemberNavItem } from "@/components/member/nav";
import { pendingTasks } from "@/server/services/member";
import { SIDEBAR_COOKIE } from "@/lib/ui-prefs";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [access, unread, children_, inv, club, tasks, jar] = await Promise.all([
    getAccess(user.id), unreadCount(user.id),
    db.select({ id: schema.guardians.id }).from(schema.guardians).where(eq(schema.guardians.guardianUserId, user.id)).limit(1),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.groupMembers).where(and(eq(schema.groupMembers.userId, user.id), eq(schema.groupMembers.status, "invited"))),
    db.select({ name: schema.clubs.name, kind: schema.clubs.kind }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId))
      .where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.status, "active"))).orderBy(sql`${schema.clubs.kind} = 'club' desc`, schema.clubs.sortOrder).limit(1),
    pendingTasks(user.id), cookies(),
  ]);
  const invites = inv[0]?.c ?? 0;
  // القائمة دليل للمشارك: مجمّعة حسب ما يريد فعله، ولكل وجهة سطر يشرحها.
  // الملف الشخصي والتشخيصي في قائمة المستخدم أعلى الشاشة حتى لا يتكررا.
  const items: MemberNavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "House", exact: true, hint: "خطوتك التالية وما يهمك اليوم" },
    { section: "استكشف", href: "/app/events", label: "الفعاليات", icon: "CalendarDays", hint: "سجّل في الورش واللقاءات" },
    { section: "استكشف", href: "/app/specializations", label: "المجالات", icon: "Shapes", hint: "اختر المجال الذي يشغفك" },
    { section: "استكشف", href: "/app/clubs", label: "الأندية والمجتمعات", icon: "Building", hint: "انضم إلى مجتمعك" },
    { section: "شارك", href: "/app/groups", label: "مجموعاتي", icon: "UsersRound", badge: invites, hint: invites ? "لديك دعوة بانتظار ردك" : "فريقك ونقاشاته" },
    { section: "شارك", href: "/app/posts", label: "مشاركاتي", icon: "MessagesSquare", badge: tasks.length, hint: tasks.length ? "تكليفات بانتظار التسليم" : "منشوراتك ومشروعاتك" },
    { section: "تعلّم وأنجز", href: "/app/library", label: "مكتبتي", icon: "LibraryBig", hint: "مصادر مختارة لك" },
    { section: "تعلّم وأنجز", href: "/app/achievements", label: "إنجازاتي", icon: "Trophy", hint: "نقاطك وشاراتك وشهاداتك" },
    ...(children_.length ? [{ section: "عائلتي", href: "/app/children", label: "أبنائي", icon: "Baby", hint: "متابعة رحلة أبنائك" } as MemberNavItem] : []),
  ];
  const mobileItems: MemberNavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "House", exact: true },
    { href: "/app/events", label: "الفعاليات", icon: "CalendarDays" },
    { href: "/app/groups", label: "مجموعاتي", icon: "UsersRound", badge: invites },
    { href: "/app/posts", label: "مشاركاتي", icon: "MessagesSquare", badge: tasks.length },
    { href: "/app/achievements", label: "إنجازاتي", icon: "Trophy" },
  ];
  const spaces = access.isStaff ? await spacesFor(access, "app") : undefined;
  const subtitle = children_.length && !club[0] ? "ولي أمر" : club[0] ? `عضو ${club[0].name}` : "عضو في المنصة";
  return <MemberShell user={user} unread={unread} invites={invites} subtitle={subtitle} items={items} mobileItems={mobileItems} spaces={spaces} collapsed={jar.get(SIDEBAR_COOKIE)?.value === "collapsed"}>{children}</MemberShell>;
}
