import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { notify } from "./notifications";

/**
 * منح النقاط حسب قاعدة مُدارة من لوحة الإدارة (point_rules). لا توجد قيم نقاط ثابتة في الشفرة.
 * يتجنب التكرار لنفس المرجع (refType/refId) ويحترم الحد اليومي.
 */
export async function awardPoints(userId: string, action: string, ref?: { type: string; id: string }, reason?: string) {
  const [rule] = await db.select().from(schema.pointRules).where(eq(schema.pointRules.action, action));
  if (!rule || !rule.active || rule.points === 0) return 0;
  if (ref) {
    const [dup] = await db.select({ id: schema.pointTransactions.id }).from(schema.pointTransactions).where(and(
      eq(schema.pointTransactions.userId, userId), eq(schema.pointTransactions.action, action),
      eq(schema.pointTransactions.refType, ref.type), eq(schema.pointTransactions.refId, ref.id)));
    if (dup) return 0;
  }
  if (rule.dailyCap) {
    const since = new Date(Date.now() - 86400_000);
    const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.pointTransactions).where(and(
      eq(schema.pointTransactions.userId, userId), eq(schema.pointTransactions.action, action), gte(schema.pointTransactions.createdAt, since)));
    if ((c?.c ?? 0) >= rule.dailyCap) return 0;
  }
  await db.insert(schema.pointTransactions).values({
    userId, points: rule.points, action, reason: reason ?? rule.name, refType: ref?.type, refId: ref?.id,
  });
  await evaluateBadges(userId);
  return rule.points;
}

export async function manualPoints(userId: string, points: number, reason: string) {
  await db.insert(schema.pointTransactions).values({ userId, points, action: "manual", reason });
  await evaluateBadges(userId);
}

export async function totalPoints(userId: string) {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${schema.pointTransactions.points}),0)::int` })
    .from(schema.pointTransactions).where(eq(schema.pointTransactions.userId, userId));
  return r?.s ?? 0;
}

export async function levelInfo(points: number) {
  const levels = await db.select().from(schema.levels).orderBy(schema.levels.minPoints);
  let current: (typeof levels)[number] | null = levels[0] ?? null;
  let next: (typeof levels)[number] | null = null;
  for (let i = 0; i < levels.length; i++) {
    if (points >= levels[i].minPoints) { current = levels[i]; next = levels[i + 1] ?? null; }
  }
  const progress = next && current ? Math.min(100, Math.round(((points - current.minPoints) / Math.max(1, next.minPoints - current.minPoints)) * 100)) : 100;
  return { current, next, progress };
}

export async function memberMetrics(userId: string) {
  const one = async (q: Promise<{ c: number }[]>) => (await q)[0]?.c ?? 0;
  const c = sql<number>`count(*)::int`;
  const [points, events_attended, posts, projects, certificates, achievements] = await Promise.all([
    totalPoints(userId),
    one(db.select({ c: sql<number>`count(distinct ${schema.eventComponents.eventId})::int` }).from(schema.attendance)
      .innerJoin(schema.eventComponents, eq(schema.eventComponents.id, schema.attendance.componentId))
      .where(and(eq(schema.attendance.userId, userId), sql`${schema.attendance.status} in ('present','late')`))),
    one(db.select({ c }).from(schema.posts).where(and(eq(schema.posts.authorId, userId), eq(schema.posts.status, "published")))),
    one(db.select({ c }).from(schema.projects).where(eq(schema.projects.ownerId, userId))),
    one(db.select({ c }).from(schema.certificates).where(eq(schema.certificates.userId, userId))),
    one(db.select({ c }).from(schema.achievements).where(and(eq(schema.achievements.userId, userId), eq(schema.achievements.status, "verified")))),
  ]);
  return { points, events_attended, posts, projects, certificates, achievements } as Record<string, number>;
}

/** تقييم قواعد الشارات المُهيأة ومنح المستحق منها */
export async function evaluateBadges(userId: string) {
  const all = await db.select().from(schema.badges).where(eq(schema.badges.active, true));
  const auto = all.filter((b) => b.rule.metric !== "manual" && typeof b.rule.min === "number");
  if (!auto.length) return [];
  const owned = new Set((await db.select({ id: schema.userBadges.badgeId }).from(schema.userBadges).where(eq(schema.userBadges.userId, userId))).map((x) => x.id));
  const metrics = await memberMetrics(userId);
  const newly = auto.filter((b) => !owned.has(b.id) && (metrics[b.rule.metric] ?? 0) >= (b.rule.min ?? Infinity));
  if (newly.length) {
    await db.insert(schema.userBadges).values(newly.map((b) => ({ userId, badgeId: b.id }))).onConflictDoNothing();
    for (const b of newly) await notify([userId], { title: `حصلت على شارة «${b.name}» 🎉`, link: "/app/achievements", kind: "badge" });
  }
  return newly;
}

export async function leaderboard(limit: number, clubId?: string) {
  const base = db.select({
    userId: schema.users.id, name: schema.users.fullName, avatar: schema.users.avatarUrl,
    points: sql<number>`coalesce(sum(${schema.pointTransactions.points}),0)::int`.as("points"),
  }).from(schema.users)
    .innerJoin(schema.pointTransactions, eq(schema.pointTransactions.userId, schema.users.id))
    .leftJoin(schema.memberProfiles, eq(schema.memberProfiles.userId, schema.users.id))
    .where(and(eq(schema.users.status, "active"), sql`coalesce(${schema.memberProfiles.showInLeaderboard}, true)`,
      clubId ? sql`exists (select 1 from memberships m where m.user_id = ${schema.users.id} and m.club_id = ${clubId} and m.status='active')` : undefined))
    .groupBy(schema.users.id)
    .orderBy(desc(sql`points`))
    .limit(limit);
  return base;
}
