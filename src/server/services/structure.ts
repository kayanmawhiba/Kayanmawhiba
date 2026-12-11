/**
 * منطق الهيكل التنظيمي: نادٍ واحد ← مجتمعات (أبرزها مجتمع الموهوبين ومجتمع الواعدين) ← مجموعات اهتمام.
 * يفصل صراحةً بين: نوع العضوية (التصنيف)، والمجتمع، ومجالات الاهتمام، ومجموعات الاهتمام.
 * (في قاعدة البيانات: المجتمعات = clubs، ومجموعات الاهتمام = specializations، ومجالات الاهتمام = interests)
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { AppError } from "./applications";
import { audit } from "../audit";
import { notify } from "./notifications";
import { eventIdsForMember } from "./events";

export const CLASSIFICATION: Record<string, string> = { gifted: "موهوب", promising: "واعد بالموهبة" };
export const TIER_LABEL: Record<string, string> = { gifted: "مجتمع الموهوبين", promising: "مجتمع الواعدين" };
const rows = async <T>(q: ReturnType<typeof sql>) => (await db.execute(q)).rows as T[];

/* ───────── المجتمع ───────── */

/** مجتمعات العضو النشطة، والأساسي منها (الموهوبين ثم الواعدين ثم غيرهما) */
export async function myCommunities(userId: string) {
  const list = await db.select({ c: schema.clubs, m: schema.memberships }).from(schema.memberships)
    .innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId))
    .where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.status, "active"), eq(schema.clubs.active, true)))
    .orderBy(sql`case ${schema.clubs.tier} when 'gifted' then 0 when 'promising' then 1 else 2 end`, asc(schema.clubs.sortOrder));
  return { primary: list[0] ?? null, all: list };
}

/** بطاقات المجتمعات الرئيسية مع أرقامها الفعلية */
export async function communityCards() {
  return rows<{ id: string; name: string; tier: string | null; color: string; description: string | null; vision: string | null; groups_enabled: boolean;
    members: number; groups: number; next_event: string | null; next_event_id: string | null; next_event_at: string | null }>(sql`
    select c.id, c.name, c.tier, c.color, c.description, c.vision, c.interest_groups_enabled groups_enabled,
      (select count(*)::int from memberships m where m.club_id = c.id and m.status = 'active') members,
      (select count(*)::int from specializations s where s.club_id = c.id and s.active) groups,
      ne.title next_event, ne.id next_event_id, ne.start_at next_event_at
    from clubs c
    left join lateral (
      select e.id, e.title, e.start_at from events e
      where e.status = 'published' and e.start_at >= now() and exists (
        select 1 from event_targets t left join specializations s on t.target_type = 'specialization' and s.id = t.target_id
        where t.event_id = e.id and (t.target_type = 'all' or (t.target_type = 'club' and t.target_id = c.id) or s.club_id = c.id))
      order by e.start_at limit 1) ne on true
    where c.active and c.tier is not null and c.visibility <> 'hidden'
    order by case c.tier when 'gifted' then 0 else 1 end, c.sort_order`);
}

/* ───────── مجالات الاهتمام ───────── */

/** ملف اهتمامات العضو: المختارة، والمكتشفة من التشخيص، والمرغوب استكشافها */
export async function interestProfile(userId: string) {
  const [mine, all, diag] = await Promise.all([
    db.select({ mi: schema.memberInterests, i: schema.interests }).from(schema.memberInterests)
      .innerJoin(schema.interests, eq(schema.interests.id, schema.memberInterests.interestId))
      .where(and(eq(schema.memberInterests.userId, userId), eq(schema.interests.active, true))).orderBy(asc(schema.interests.sortOrder)),
    db.select().from(schema.interests).where(eq(schema.interests.active, true)).orderBy(asc(schema.interests.sortOrder)),
    db.select({ scores: schema.diagnosticResults.scores }).from(schema.diagnosticResults).where(eq(schema.diagnosticResults.userId, userId)).orderBy(desc(schema.diagnosticResults.completedAt)).limit(1),
  ]);
  const scores = diag[0]?.scores ?? {};
  const discovered = all.filter((i) => (scores[i.id] ?? 0) > 0).map((i) => ({ i, score: Math.round(scores[i.id]) })).sort((a, b) => b.score - a.score).slice(0, 6);
  // المجال الواحد يظهر مرة واحدة: «أميل إليه» مقدَّم على «أرغب في استكشافه»
  const favorites = mine.filter((x) => x.mi.kind === "interest");
  const favIds = new Set(favorites.map((x) => x.i.id));
  return {
    favorites,
    explore: mine.filter((x) => x.mi.kind === "explore" && !favIds.has(x.i.id)),
    discovered, all, hasDiagnostic: !!diag[0],
  };
}

/** هل ينتمي العضو إلى مجتمع يتيح مجموعات اهتمام؟ */
export async function hasInterestGroups(userId: string) {
  const r = await rows<{ x: number }>(sql`select 1 x from memberships m join clubs c on c.id = m.club_id
    where m.user_id = ${userId} and m.status = 'active' and c.active and c.interest_groups_enabled limit 1`);
  return r.length > 0;
}

/* ───────── مجموعات الاهتمام ───────── */

/** مجموعات العضو الفعلية مع المشرف والأعضاء والفعالية القادمة وآخر تحديث وتقدم الخطة */
export async function myInterestGroups(userId: string) {
  return rows<{ id: string; name: string; color: string; icon: string | null; status: string; is_primary: boolean; community: string; supervisor: string | null;
    members: number; next_event: string | null; next_event_id: string | null; next_event_at: string | null; last_update: string | null; plan_progress: number | null }>(sql`
    select s.id, s.name, s.color, s.icon, sm.status, sm.is_primary, c.name community, u.full_name supervisor,
      (select count(*)::int from specialization_members x where x.specialization_id = s.id and x.status = 'active') members,
      ne.title next_event, ne.id next_event_id, ne.start_at next_event_at,
      greatest(
        (select max(p.created_at) from posts p where p.scope_type = 'specialization' and p.scope_id = s.id and p.status = 'published'),
        (select max(pr.updated_at) from projects pr where pr.specialization_id = s.id),
        (select max(pi.updated_at) from plan_items pi join group_plans gp on gp.id = pi.plan_id where gp.specialization_id = s.id)) last_update,
      (select round(avg(pi.progress))::int from plan_items pi join group_plans gp on gp.id = pi.plan_id
        where gp.specialization_id = s.id and gp.status = 'active' and pi.parent_id is null) plan_progress
    from specialization_members sm
    join specializations s on s.id = sm.specialization_id
    join clubs c on c.id = s.club_id
    left join users u on u.id = s.supervisor_user_id
    left join lateral (
      select e.id, e.title, e.start_at from events e join event_targets t on t.event_id = e.id
      where t.target_type = 'specialization' and t.target_id = s.id and e.status = 'published' and e.start_at >= now()
      order by e.start_at limit 1) ne on true
    where sm.user_id = ${userId} and sm.status <> 'ended' and s.active
    order by sm.is_primary desc, sm.joined_at`);
}

/** المجموعات المتاحة للاستكشاف في مجتمعات العضو التي تتيح مجموعات اهتمام */
export async function exploreGroups(userId: string) {
  // المجموعات المتاحة في مجتمع العضو التي لم ينضم إليها بعد (الطلبات المعلقة تبقى ظاهرة بحالتها)
  return rows<{ id: string; name: string; description: string | null; color: string; icon: string | null; community: string; supervisor: string | null;
    members: number; capacity: number | null; my_status: string | null; matched: string | null; match: number; recommended: boolean }>(sql`
    select s.id, s.name, s.description, s.color, s.icon, c.name community, u.full_name supervisor,
      (select count(*)::int from specialization_members x where x.specialization_id = s.id and x.status = 'active') members, s.capacity,
      (select sm.status from specialization_members sm where sm.specialization_id = s.id and sm.user_id = ${userId}) my_status,
      (select string_agg(distinct i.name, '، ') from specialization_interests si join member_interests mi on mi.interest_id = si.interest_id and mi.user_id = ${userId}
        join interests i on i.id = si.interest_id where si.specialization_id = s.id) matched,
      (select count(distinct si.interest_id)::int from specialization_interests si join member_interests mi on mi.interest_id = si.interest_id and mi.user_id = ${userId}
        where si.specialization_id = s.id) match,
      exists (select 1 from diagnostic_results d, jsonb_array_elements(d.recommendations) r
        where d.user_id = ${userId} and r->>'type' = 'specialization' and r->>'id' = s.id::text) recommended
    from specializations s
    join clubs c on c.id = s.club_id and c.active and c.interest_groups_enabled
    join memberships m on m.club_id = c.id and m.user_id = ${userId} and m.status = 'active'
    left join users u on u.id = s.supervisor_user_id
    where s.active and not exists (select 1 from specialization_members sm where sm.specialization_id = s.id and sm.user_id = ${userId} and sm.status = 'active')
    order by (select count(*) from specialization_interests si join member_interests mi on mi.interest_id = si.interest_id and mi.user_id = ${userId} where si.specialization_id = s.id) desc,
      recommended desc, s.sort_order`);
}

/** تحديد المجموعة الرئيسية للعضو (واحدة فقط) */
export async function setPrimaryGroup(userId: string, specializationId: string) {
  const [m] = await db.select().from(schema.specializationMembers).where(and(eq(schema.specializationMembers.userId, userId),
    eq(schema.specializationMembers.specializationId, specializationId), eq(schema.specializationMembers.status, "active")));
  if (!m) throw new AppError("يجب أن تكون عضواً نشطاً في المجموعة");
  await db.transaction(async (tx) => {
    await tx.update(schema.specializationMembers).set({ isPrimary: false }).where(eq(schema.specializationMembers.userId, userId));
    await tx.update(schema.specializationMembers).set({ isPrimary: true }).where(eq(schema.specializationMembers.id, m.id));
  });
}

/** فريق إشراف المجموعة: المشرف الرئيسي + الفريق المساند */
export async function groupStaff(specializationId: string) {
  return rows<{ user_id: string; name: string; avatar: string | null; role: string }>(sql`
    select u.id user_id, u.full_name name, u.avatar_url avatar, 'supervisor' role from specializations s join users u on u.id = s.supervisor_user_id where s.id = ${specializationId}
    union all
    select u.id, u.full_name, u.avatar_url, st.role from specialization_staff st join users u on u.id = st.user_id
    where st.specialization_id = ${specializationId} and st.user_id is distinct from (select supervisor_user_id from specializations where id = ${specializationId})`);
}

/* ───────── خطة المجموعة والتقويم ───────── */

export type PlanItem = typeof schema.planItems.$inferSelect & { owner: string | null; children: PlanItem[] };

/** خطط المجموعة مع بنودها مرتبة شجرياً ونسبة التقدم */
export async function groupPlans(specializationId: string, opts: { includeHidden?: boolean } = {}) {
  const plans = await db.select().from(schema.groupPlans).where(eq(schema.groupPlans.specializationId, specializationId))
    .orderBy(sql`case ${schema.groupPlans.status} when 'active' then 0 when 'draft' then 1 else 2 end`, desc(schema.groupPlans.startDate));
  const visible = opts.includeHidden ? plans : plans.filter((p) => p.visibleToMembers && p.status !== "draft");
  if (!visible.length) return [];
  const items = await db.select({ i: schema.planItems, owner: schema.users.fullName }).from(schema.planItems)
    .leftJoin(schema.users, eq(schema.users.id, schema.planItems.ownerUserId))
    .where(inArray(schema.planItems.planId, visible.map((p) => p.id))).orderBy(asc(schema.planItems.sortOrder), asc(schema.planItems.startDate));
  return visible.map((p) => {
    const mine = items.filter((x) => x.i.planId === p.id).map((x) => ({ ...x.i, owner: x.owner, children: [] as PlanItem[] }));
    const byId = new Map(mine.map((x) => [x.id, x]));
    const roots: PlanItem[] = [];
    for (const x of mine) (x.parentId && byId.get(x.parentId) ? byId.get(x.parentId)!.children : roots).push(x);
    const progress = roots.length ? Math.round(roots.reduce((a, r) => a + r.progress, 0) / roots.length) : 0;
    const done = mine.filter((x) => x.status === "done").length;
    return { plan: p, items: roots, flat: mine, progress, done, total: mine.length };
  });
}

/** يحسب تقدم المبادرة من بنودها الفرعية إن وُجدت */
export async function rollupProgress(planId: string) {
  await db.execute(sql`
    update plan_items p set progress = sub.avg_p,
      status = case when sub.avg_p >= 100 then 'done' when sub.avg_p > 0 and p.status = 'planned' then 'in_progress' else p.status end,
      updated_at = now()
    from (select parent_id, round(avg(progress))::int avg_p from plan_items where plan_id = ${planId} and parent_id is not null group by parent_id) sub
    where p.id = sub.parent_id`);
}

export type CalendarEntry = { date: string; end?: string | null; kind: "event" | "session" | "deadline" | "plan" | "milestone"; title: string; sub?: string | null; href?: string | null; color: string };

/** تقويم المجموعة: الفعاليات ومكوناتها، ومواعيد التسليم، وبنود الخطة ومعالمها */
export async function groupCalendar(specializationId: string, from = new Date(Date.now() - 30 * 86400_000)): Promise<CalendarEntry[]> {
  const [sessions, planRows] = await Promise.all([
    rows<{ event_id: string; event_title: string; comp_title: string | null; start_at: string | null; end_at: string | null; assignment: string | null; type_color: string | null; single: boolean }>(sql`
      select e.id event_id, e.title event_title, c.title comp_title, coalesce(c.start_at, e.start_at) start_at, coalesce(c.end_at, e.end_at) end_at,
        c.assignment, et.color type_color, (select count(*) from event_components x where x.event_id = e.id) <= 1 single
      from events e join event_targets t on t.event_id = e.id and t.target_type = 'specialization' and t.target_id = ${specializationId}
      left join event_types et on et.id = e.type_id
      left join event_components c on c.event_id = e.id
      where e.status in ('published', 'closed') and coalesce(c.start_at, e.start_at) >= ${from.toISOString()}`),
    rows<{ id: string; title: string; kind: string; start_date: string | null; end_date: string | null; status: string; plan: string }>(sql`
      select pi.id, pi.title, pi.kind, pi.start_date, pi.end_date, pi.status, gp.title plan
      from plan_items pi join group_plans gp on gp.id = pi.plan_id
      where gp.specialization_id = ${specializationId} and gp.status <> 'draft' and gp.visible_to_members
        and coalesce(pi.end_date, pi.start_date) >= ${from.toISOString().slice(0, 10)}`),
  ]);
  const out: CalendarEntry[] = [];
  for (const s of sessions) {
    if (!s.start_at) continue;
    out.push({ date: s.start_at, end: s.end_at, kind: s.single ? "event" : "session", title: s.single || !s.comp_title ? s.event_title : s.comp_title, sub: s.single ? null : s.event_title, href: `/app/events/${s.event_id}`, color: s.type_color ?? "#087EAE" });
    if (s.assignment && s.end_at) out.push({ date: s.end_at, kind: "deadline", title: `تسليم: ${s.comp_title ?? s.event_title}`, sub: s.event_title, href: `/app/events/${s.event_id}`, color: "#FFAA24" });
  }
  for (const p of planRows) {
    const date = p.kind === "milestone" || p.kind === "output" ? (p.end_date ?? p.start_date) : (p.start_date ?? p.end_date);
    if (!date) continue;
    out.push({ date, end: p.kind === "milestone" ? null : p.end_date, kind: p.kind === "milestone" || p.kind === "output" ? "milestone" : "plan", title: p.title, sub: p.plan, href: `?tab=plan#i-${p.id}`, color: p.kind === "milestone" || p.kind === "output" ? "#7950E8" : "#3F7592" });
  }
  // إزالة التكرار (الفعالية بمكون واحد قد تظهر مرتين)
  const seen = new Set<string>();
  return out.filter((e) => { const k = `${e.kind}|${e.title}|${e.date}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** مؤشرات أداء المجموعة (للمشرف والإدارة) */
export async function groupKpis(specializationId: string) {
  const [r] = await rows<{ members: number; pending: number; events: number; attendance: number | null; projects: number; projects_done: number; posts30: number }>(sql`
    select
      (select count(*)::int from specialization_members where specialization_id = ${specializationId} and status = 'active') members,
      (select count(*)::int from specialization_members where specialization_id = ${specializationId} and status = 'pending') pending,
      (select count(*)::int from event_targets t join events e on e.id = t.event_id where t.target_type = 'specialization' and t.target_id = ${specializationId} and e.status in ('published','closed')) events,
      (select round(100.0 * count(*) filter (where a.status in ('present','late')) / nullif(count(*), 0))::int
        from attendance a join event_components c on c.id = a.component_id join event_targets t on t.event_id = c.event_id
        where t.target_type = 'specialization' and t.target_id = ${specializationId}) attendance,
      (select count(*)::int from projects where specialization_id = ${specializationId}) projects,
      (select count(*)::int from projects where specialization_id = ${specializationId} and status = 'approved') projects_done,
      (select count(*)::int from posts where scope_type = 'specialization' and scope_id = ${specializationId} and created_at > now() - interval '30 days') posts30`);
  return r;
}

/* ───────── المشروعات والمهام ───────── */

export async function myProjects(userId: string) {
  return rows<{ id: string; title: string; description: string | null; status: string; group_name: string | null; group_id: string | null; updated_at: string; members: number; owner: boolean }>(sql`
    select p.id, p.title, p.description, p.status, s.name group_name, s.id group_id, p.updated_at,
      (select count(*)::int from project_members pm where pm.project_id = p.id) members, p.owner_id = ${userId} owner
    from projects p left join specializations s on s.id = p.specialization_id
    where p.owner_id = ${userId} or exists (select 1 from project_members pm where pm.project_id = p.id and pm.user_id = ${userId})
    order by p.updated_at desc`);
}

/** مهام العضو: بنود الخطط المسندة إليه ولم تكتمل */
export async function myPlanTasks(userId: string) {
  return rows<{ id: string; title: string; end_date: string | null; status: string; progress: number; group_id: string; group_name: string }>(sql`
    select pi.id, pi.title, pi.end_date, pi.status, pi.progress, s.id group_id, s.name group_name
    from plan_items pi join group_plans gp on gp.id = pi.plan_id join specializations s on s.id = gp.specialization_id
    where pi.owner_user_id = ${userId} and pi.status <> 'done' and gp.status = 'active'
    order by pi.end_date nulls last limit 20`);
}

/** آخر المستجدات: إعلانات ومنشورات من نطاقات العضو (النادي، مجتمعه، مجموعاته) */
export async function latestUpdates(userId: string, limit = 6) {
  return rows<{ id: string; kind: string; title: string | null; content: string; created_at: string; author: string; scope_type: string; scope_name: string | null; scope_id: string | null }>(sql`
    select p.id, p.kind, p.title, p.content, p.created_at, u.full_name author, p.scope_type, p.scope_id,
      coalesce(c.name, s.name, g.name) scope_name
    from posts p join users u on u.id = p.author_id
    left join clubs c on p.scope_type = 'club' and c.id = p.scope_id
    left join specializations s on p.scope_type = 'specialization' and s.id = p.scope_id
    left join groups g on p.scope_type = 'group' and g.id = p.scope_id
    where p.status = 'published' and (
      p.scope_type = 'platform'
      or (p.scope_type = 'club' and exists (select 1 from memberships m where m.club_id = p.scope_id and m.user_id = ${userId} and m.status = 'active'))
      or (p.scope_type = 'specialization' and exists (select 1 from specialization_members m where m.specialization_id = p.scope_id and m.user_id = ${userId} and m.status = 'active'))
      or (p.scope_type = 'group' and exists (select 1 from group_members m where m.group_id = p.scope_id and m.user_id = ${userId} and m.status = 'active')))
    order by p.pinned desc, p.created_at desc limit ${limit}`);
}

/** الفعاليات القادمة للعضو مصنفة: مسجل بها، مرتبطة بمجموعاته، مقترحة */
export async function upcomingForHome(userId: string, limit = 6) {
  const ids = await eventIdsForMember(userId);
  if (!ids.length) return [];
  return rows<{ id: string; title: string; start_at: string | null; cover_url: string | null; type_name: string | null; type_icon: string | null; type_color: string | null;
    reg_status: string | null; via_group: string | null }>(sql`
    select e.id, e.title, e.start_at, e.cover_url, et.name type_name, et.icon type_icon, et.color type_color,
      (select r.status from registrations r where r.event_id = e.id and r.user_id = ${userId} and r.status not in ('cancelled','rejected') limit 1) reg_status,
      (select s.name from event_targets t join specializations s on s.id = t.target_id join specialization_members sm on sm.specialization_id = s.id and sm.user_id = ${userId} and sm.status = 'active'
        where t.event_id = e.id and t.target_type = 'specialization' limit 1) via_group
    from events e left join event_types et on et.id = e.type_id
    where e.id in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) and e.status = 'published' and coalesce(e.end_at, e.start_at) >= now()
    order by (select count(*) from registrations r where r.event_id = e.id and r.user_id = ${userId} and r.status not in ('cancelled','rejected')) desc, e.start_at
    limit ${limit}`);
}

/* ───────── التصنيف والانتقال بين المجتمعات ───────── */

/** قرار إداري موثق: تصنيف العضو و/أو نقله إلى مجتمع آخر */
export async function classifyMember(actorId: string, userId: string, input: { classification: string | null; toClubId: string | null; reason: string }) {
  if (!input.reason || input.reason.trim().length < 5) throw new AppError("يجب توثيق سبب القرار (5 أحرف على الأقل)");
  if (input.classification && !(input.classification in CLASSIFICATION)) throw new AppError("تصنيف غير صحيح");
  const [profile] = await db.select({ c: schema.memberProfiles.classification }).from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, userId));
  const { primary } = await myCommunities(userId);
  const fromClubId = primary?.c.id ?? null;
  let toClub: typeof schema.clubs.$inferSelect | undefined;
  if (input.toClubId && input.toClubId !== fromClubId) {
    [toClub] = await db.select().from(schema.clubs).where(and(eq(schema.clubs.id, input.toClubId), eq(schema.clubs.active, true)));
    if (!toClub) throw new AppError("المجتمع غير موجود أو غير نشط");
  }
  const newClass = input.classification ?? profile?.c ?? null;
  // المجتمع ذو الدور المحدد يتطلب تصنيفاً مطابقاً
  if (toClub?.tier && newClass !== toClub.tier) throw new AppError(`الانتقال إلى «${toClub.name}» يتطلب تصنيف العضو «${CLASSIFICATION[toClub.tier]}»`);
  await db.transaction(async (tx) => {
    if (input.classification !== undefined && input.classification !== (profile?.c ?? null)) {
      await tx.insert(schema.memberProfiles).values({ userId, classification: input.classification })
        .onConflictDoUpdate({ target: schema.memberProfiles.userId, set: { classification: input.classification } });
    }
    if (toClub) {
      await tx.insert(schema.memberships).values({ userId, clubId: toClub.id, status: "active", notes: input.reason })
        .onConflictDoUpdate({ target: [schema.memberships.userId, schema.memberships.clubId], set: { status: "active", notes: input.reason, joinedAt: new Date() } });
      // ينتهي الانتماء للمجتمع ذي الدور السابق فقط؛ المجتمعات الإضافية تبقى
      if (fromClubId && primary?.c.tier) {
        await tx.update(schema.memberships).set({ status: "ended", notes: `نُقل إلى ${toClub.name}: ${input.reason}` })
          .where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.clubId, fromClubId)));
        // مجموعات الاهتمام في المجتمع السابق تنتهي (لا تُحذف)
        await tx.execute(sql`update specialization_members sm set status = 'ended', is_primary = false
          from specializations s where s.id = sm.specialization_id and s.club_id = ${fromClubId} and sm.user_id = ${userId} and sm.status <> 'ended'`);
      }
    }
    await tx.insert(schema.membershipChanges).values({
      userId, action: toClub ? "transfer" : "classify", fromClubId: toClub ? fromClubId : null, toClubId: toClub?.id ?? null,
      fromClassification: profile?.c ?? null, toClassification: newClass, reason: input.reason.trim(), decidedBy: actorId,
    });
  });
  await audit(actorId, toClub ? "member.transfer" : "member.classify", "user", userId, { to: toClub?.id, classification: newClass });
  await notify([userId], toClub
    ? { title: `انتقلت عضويتك إلى ${toClub.name}`, body: "مبارك! استكشف مجتمعك الجديد ومجموعاته.", link: "/app/community", kind: "membership" }
    : { title: "تم تحديث تصنيف عضويتك", body: newClass ? `نوع عضويتك الآن: ${CLASSIFICATION[newClass]}` : undefined, link: "/app/community", kind: "membership" });
}

export async function membershipHistory(userId: string) {
  return rows<{ id: string; action: string; from_club: string | null; to_club: string | null; from_classification: string | null; to_classification: string | null; reason: string | null; by: string | null; created_at: string }>(sql`
    select h.id, h.action, fc.name from_club, tc.name to_club, h.from_classification, h.to_classification, h.reason, u.full_name by, h.created_at
    from membership_changes h left join clubs fc on fc.id = h.from_club_id left join clubs tc on tc.id = h.to_club_id left join users u on u.id = h.decided_by
    where h.user_id = ${userId} order by h.created_at desc`);
}

/** أرقام الإنجازات المختصرة للصفحة الرئيسية */
export async function achievementSummary(userId: string) {
  const [r] = await rows<{ badges: number; certs: number; achs: number; last_title: string | null; last_at: string | null; last_kind: string | null }>(sql`
    select (select count(*)::int from user_badges where user_id = ${userId}) badges,
      (select count(*)::int from certificates where user_id = ${userId}) certs,
      (select count(*)::int from achievements where user_id = ${userId} and status = 'verified') achs,
      l.title last_title, l.at last_at, l.kind last_kind
    from (select 1) x left join lateral (
      select * from (
        select b.name title, ub.awarded_at at, 'badge' kind from user_badges ub join badges b on b.id = ub.badge_id where ub.user_id = ${userId}
        union all select coalesce(e.title, 'شهادة'), c.issued_at, 'cert' from certificates c left join events e on e.id = c.event_id where c.user_id = ${userId}
        union all select a.title, a.created_at, 'achievement' from achievements a where a.user_id = ${userId} and a.status = 'verified'
      ) z order by at desc limit 1) l on true`);
  return r;
}



/** ترتيب أقسام الصفحة الرئيسية وتفعيلها */
export async function homeSections() {
  const { resolveHomeSections, HOME_SECTIONS_SETTING } = await import("@/lib/home-sections");
  const [r] = await db.select().from(schema.settings).where(eq(schema.settings.key, HOME_SECTIONS_SETTING));
  return resolveHomeSections(r?.value);
}
