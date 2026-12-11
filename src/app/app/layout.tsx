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
  const [access, unread, children_, inv, club, tasks, jar, groupsCommunity, teams, sm] = await Promise.all([
    getAccess(user.id), unreadCount(user.id),
    db.select({ id: schema.guardians.id }).from(schema.guardians).where(eq(schema.guardians.guardianUserId, user.id)).limit(1),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.groupMembers).where(and(eq(schema.groupMembers.userId, user.id), eq(schema.groupMembers.status, "invited"))),
    db.select({ name: schema.clubs.name, kind: schema.clubs.kind }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId))
      .where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.status, "active"), eq(schema.clubs.active, true))).orderBy(sql`case ${schema.clubs.tier} when 'gifted' then 0 when 'promising' then 1 else 2 end`, schema.clubs.sortOrder).limit(1),
    pendingTasks(user.id), cookies(),
    db.select({ id: schema.clubs.id }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId))
      .where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.status, "active"), eq(schema.clubs.active, true), eq(schema.clubs.interestGroupsEnabled, true))).limit(1),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.groupMembers).where(and(eq(schema.groupMembers.userId, user.id), eq(schema.groupMembers.status, "active"))),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.specializationMembers).where(and(eq(schema.specializationMembers.userId, user.id), eq(schema.specializationMembers.status, "active"))),
  ]);
  const myGroupCount = sm[0]?.c ?? 0;
  const invites = inv[0]?.c ?? 0;
  // القائمة ديناميكية حسب مجتمع العضو: مجموعات الاهتمام تظهر لمن ينتمي لمجتمع يتيحها فقط.
  const hasGroups = groupsCommunity.length > 0;
  const hasTeams = (teams[0]?.c ?? 0) > 0 || invites > 0;
  const items: MemberNavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "House", exact: true, hint: "خطوتك التالية وما يهمك اليوم" },
    { section: "مساحتي", href: "/app/community", label: "مجتمعي", icon: "Building", hint: club[0] ? club[0].name : "تعرّف على مجتمعات النادي" },
    { section: "مساحتي", href: "/app/interests", label: "مجالات اهتماماتي", icon: "Heart", hint: "ميولك · لا تتطلب انضماماً" },
    ...(hasGroups ? [
      { section: "مجموعات الاهتمام", href: "/app/specializations", label: "مجموعات اهتماماتي", icon: "UsersRound", exact: true, hint: myGroupCount ? `انضممت إلى ${myGroupCount}` : "لم تنضم إلى مجموعة بعد" },
      { section: "مجموعات الاهتمام", href: "/app/specializations/explore", label: "استكشف المجموعات", icon: "Telescope", hint: "مجموعات لم تنضم إليها بعد" },
    ] as MemberNavItem[] : []),
    ...(hasTeams ? [{ section: hasGroups ? "مجموعات الاهتمام" : "أنشطتي", href: "/app/groups", label: "فرقي", icon: "UsersRound", badge: invites, hint: invites ? "لديك دعوة بانتظار ردك" : "فرق العمل ونقاشاتها" } as MemberNavItem] : []),
    { section: "أنشطتي", href: "/app/events", label: "الفعاليات", icon: "CalendarDays", hint: "سجّل في الورش واللقاءات" },
    { section: "أنشطتي", href: "/app/projects", label: "مشروعاتي", icon: "Rocket", badge: tasks.length, hint: tasks.length ? "مهام بانتظار التسليم" : "مشروعاتك ومهامك" },
    { section: "تعلّم وأنجز", href: "/app/library", label: "المكتبة", icon: "LibraryBig", hint: "مصادر معرفية مختارة" },
    { section: "تعلّم وأنجز", href: "/app/achievements", label: "إنجازاتي", icon: "Trophy", hint: "نقاطك وشاراتك وشهاداتك" },
    { section: "تعلّم وأنجز", href: "/app/profile", label: "ملفي الشخصي", icon: "UserRound", hint: "بياناتك وخصوصيتك" },
    ...(children_.length ? [{ section: "عائلتي", href: "/app/children", label: "أبنائي", icon: "Baby", hint: "متابعة رحلة أبنائك" } as MemberNavItem] : []),
  ];
  const mobileItems: MemberNavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "House", exact: true },
    { href: "/app/community", label: "مجتمعي", icon: "Building" },
    hasGroups ? { href: "/app/specializations", label: "مجموعاتي", icon: "Shapes" } : { href: "/app/interests", label: "اهتماماتي", icon: "Compass" },
    { href: "/app/events", label: "الفعاليات", icon: "CalendarDays" },
    { href: "/app/projects", label: "مشروعاتي", icon: "Rocket", badge: tasks.length },
  ];
  const spaces = access.isStaff ? await spacesFor(access, "app") : undefined;
  const subtitle = children_.length && !club[0] ? "ولي أمر" : club[0] ? `عضو ${club[0].name}` : "عضو في المنصة";
  return <MemberShell user={user} unread={unread} invites={invites} subtitle={subtitle} items={items} mobileItems={mobileItems} spaces={spaces} collapsed={jar.get(SIDEBAR_COOKIE)?.value === "collapsed"}>{children}</MemberShell>;
}
