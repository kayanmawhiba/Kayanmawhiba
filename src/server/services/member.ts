import { and, asc, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { eventIdsForMember, memberScopes } from "./events";

export async function myClubs(userId: string) {
  return db.select({ m: schema.memberships, c: schema.clubs }).from(schema.memberships)
    .innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId))
    .where(eq(schema.memberships.userId, userId)).orderBy(asc(schema.clubs.sortOrder));
}

export async function mySpecializations(userId: string) {
  return db.select({ m: schema.specializationMembers, s: schema.specializations, clubName: schema.clubs.name, clubSlug: schema.clubs.slug })
    .from(schema.specializationMembers)
    .innerJoin(schema.specializations, eq(schema.specializations.id, schema.specializationMembers.specializationId))
    .innerJoin(schema.clubs, eq(schema.clubs.id, schema.specializations.clubId))
    .where(eq(schema.specializationMembers.userId, userId)).orderBy(asc(schema.specializations.sortOrder));
}

export async function myGroups(userId: string) {
  return db.select({ gm: schema.groupMembers, g: schema.groups }).from(schema.groupMembers)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.groupMembers.groupId))
    .where(and(eq(schema.groupMembers.userId, userId), eq(schema.groups.active, true)));
}

export async function upcomingEventsFor(userId: string, limit = 20) {
  const ids = await eventIdsForMember(userId);
  if (!ids.length) return [];
  return db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events)
    .leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId))
    .where(and(inArray(schema.events.id, ids), eq(schema.events.status, "published"),
      or(isNull(schema.events.endAt), gte(schema.events.endAt, new Date()), and(isNull(schema.events.endAt), gte(schema.events.startAt, new Date())))))
    .orderBy(asc(schema.events.startAt)).limit(limit);
}

export async function myRegistrations(userId: string) {
  return db.select({ r: schema.registrations, e: schema.events, comp: schema.eventComponents }).from(schema.registrations)
    .innerJoin(schema.events, eq(schema.events.id, schema.registrations.eventId))
    .leftJoin(schema.eventComponents, eq(schema.eventComponents.id, schema.registrations.componentId))
    .where(eq(schema.registrations.userId, userId)).orderBy(desc(schema.registrations.createdAt));
}

/** المهام المطلوبة: تكليفات مكونات فعاليات مسجّل فيها دون تسليم */
export async function pendingTasks(userId: string) {
  const r = await db.execute<{ component_id: string; title: string; assignment: string; event_id: string; event_title: string; start_at: string | null }>(sql`
    select c.id component_id, c.title, c.assignment, e.id event_id, e.title event_title, c.start_at
    from event_components c join events e on e.id = c.event_id
    where c.assignment is not null and c.assignment <> '' and e.status in ('published','closed')
      and exists (select 1 from registrations r where r.event_id = e.id and r.user_id = ${userId} and r.status = 'confirmed'
                  and (r.component_id is null or r.component_id = c.id))
      and not exists (select 1 from assignment_submissions s where s.component_id = c.id and s.user_id = ${userId})
    order by c.start_at nulls last limit 10`);
  return r.rows;
}

export async function latestAnnouncements(userId: string, limit = 5) {
  const sc = await memberScopes(userId);
  const conds = [eq(schema.posts.scopeType, "platform")];
  if (sc.clubIds.length) conds.push(and(eq(schema.posts.scopeType, "club"), inArray(schema.posts.scopeId, sc.clubIds))!);
  if (sc.specIds.length) conds.push(and(eq(schema.posts.scopeType, "specialization"), inArray(schema.posts.scopeId, sc.specIds))!);
  if (sc.groupIds.length) conds.push(and(eq(schema.posts.scopeType, "group"), inArray(schema.posts.scopeId, sc.groupIds))!);
  return db.select({ p: schema.posts, author: schema.users.fullName }).from(schema.posts)
    .innerJoin(schema.users, eq(schema.users.id, schema.posts.authorId))
    .where(and(eq(schema.posts.kind, "announcement"), eq(schema.posts.status, "published"), or(...conds)))
    .orderBy(desc(schema.posts.pinned), desc(schema.posts.createdAt)).limit(limit);
}

export async function myBadges(userId: string) {
  return db.select({ b: schema.badges, at: schema.userBadges.awardedAt }).from(schema.userBadges)
    .innerJoin(schema.badges, eq(schema.badges.id, schema.userBadges.badgeId))
    .where(eq(schema.userBadges.userId, userId)).orderBy(desc(schema.userBadges.awardedAt));
}

export async function latestApplication(userId: string) {
  const [a] = await db.select({ a: schema.membershipApplications, s: schema.applicationStatuses }).from(schema.membershipApplications)
    .innerJoin(schema.applicationStatuses, eq(schema.applicationStatuses.key, schema.membershipApplications.statusKey))
    .where(eq(schema.membershipApplications.userId, userId)).orderBy(desc(schema.membershipApplications.createdAt)).limit(1);
  return a ?? null;
}

export async function latestDiagnostic(userId: string) {
  const [r] = await db.select().from(schema.diagnosticResults).where(eq(schema.diagnosticResults.userId, userId)).orderBy(desc(schema.diagnosticResults.completedAt)).limit(1);
  return r ?? null;
}

/** مؤشر التقدم الشخصي: نسبة إكمال خطوات الرحلة */
export async function journeyProgress(userId: string) {
  const [profile] = await db.select().from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, userId));
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  const [clubs, specs, diag, regs, att] = await Promise.all([
    db.select({ c: sql<number>`count(*)::int` }).from(schema.memberships).where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.status, "active"))),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.specializationMembers).where(and(eq(schema.specializationMembers.userId, userId), eq(schema.specializationMembers.status, "active"))),
    latestDiagnostic(userId),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.registrations).where(and(eq(schema.registrations.userId, userId), eq(schema.registrations.status, "confirmed"))),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.attendance).where(and(eq(schema.attendance.userId, userId), inArray(schema.attendance.status, ["present", "late"]))),
  ]);
  const steps = [
    { label: "استكمال الملف الشخصي", done: !!(profile?.city && profile?.birthDate && (profile?.bio || profile?.skills) && u?.avatarUrl), href: "/app/profile" },
    { label: "إكمال الاختبار التشخيصي", done: !!diag, href: "/app/diagnostic" },
    { label: "الانضمام إلى نادٍ أو مجتمع", done: (clubs[0]?.c ?? 0) > 0, href: "/app/clubs" },
    { label: "الانضمام إلى مجال تخصصي", done: (specs[0]?.c ?? 0) > 0, href: "/app/specializations" },
    { label: "التسجيل في فعالية", done: (regs[0]?.c ?? 0) > 0, href: "/app/events" },
    { label: "حضور أول فعالية", done: (att[0]?.c ?? 0) > 0, href: "/app/events" },
  ];
  return { steps, percent: Math.round((steps.filter((s) => s.done).length / steps.length) * 100) };
}

/** أرقام لوحة العضو: الأندية والمجتمعات والمجالات والمشاركات والإنجازات (من البيانات الفعلية) */
export async function memberCounts(userId: string) {
  const r = await db.execute<{ clubs: number; communities: number; specs: number; posts: number; badges: number; certs: number; achs: number; projects: number }>(sql`
    select
      (select count(*)::int from memberships m join clubs c on c.id=m.club_id where m.user_id=${userId} and m.status='active' and c.kind='club') clubs,
      (select count(*)::int from memberships m join clubs c on c.id=m.club_id where m.user_id=${userId} and m.status='active' and c.kind='community') communities,
      (select count(*)::int from specialization_members where user_id=${userId} and status='active') specs,
      (select count(*)::int from posts where author_id=${userId} and status='published') posts,
      (select count(*)::int from user_badges where user_id=${userId}) badges,
      (select count(*)::int from certificates where user_id=${userId}) certs,
      (select count(*)::int from achievements where user_id=${userId} and status='verified') achs,
      (select count(*)::int from project_members where user_id=${userId}) projects`);
  const x = r.rows[0];
  return { ...x, achievements: x.badges + x.certs + x.achs };
}

/** ترتيب العضو في لوحة المتصدرين (null إن لم يظهر فيها) */
export async function myRank(userId: string) {
  const r = await db.execute<{ rank: number; total: number }>(sql`
    with t as (select u.id, coalesce(sum(pt.points),0) p from users u join point_transactions pt on pt.user_id=u.id
      left join member_profiles mp on mp.user_id=u.id where u.status='active' and coalesce(mp.show_in_leaderboard, true) group by u.id)
    select (select count(*)::int + 1 from t where p > (select p from t where id=${userId})) rank, (select count(*)::int from t) total
    where exists (select 1 from t where id=${userId})`);
  return r.rows[0] ?? null;
}

/** شارات لم يحصل عليها العضو بعد (للتحفيز) */
export async function nextBadges(userId: string, limit = 3) {
  const r = await db.execute<{ id: string; name: string; description: string | null; icon: string; color: string }>(sql`
    select b.id, b.name, b.description, b.icon, b.color from badges b where b.active
      and not exists (select 1 from user_badges ub where ub.badge_id=b.id and ub.user_id=${userId})
      and coalesce(b.rule->>'metric','') <> 'manual' order by (b.rule->>'min')::int nulls last limit ${limit}`);
  return r.rows;
}
