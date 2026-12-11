import { adminEntry } from "@/lib/admin-nav";
/**
 * مساحة عمل مدير النادي: بيانات تشغيلية لنادٍ واحد (لا تتعدى نطاقه).
 */
import { asc, eq, inArray } from "drizzle-orm";
import { sql, type SQL } from "drizzle-orm";
import { db, schema } from "../db";
import type { Access } from "../rbac";

const rows = async <T,>(q: SQL) => (await db.execute(q)).rows as T[];
const num = async (q: SQL) => Number((await db.execute(q)).rows[0]?.c ?? 0);

/** الأندية التي يديرها المستخدم (منح على مستوى النادي). مدير المنصة يرى كل الأندية. */
export async function managedClubs(access: Access) {
  const s = access.scope("clubs.members");
  if (s.all) return db.select().from(schema.clubs).orderBy(asc(schema.clubs.sortOrder));
  if (!s.clubIds.size) return [];
  return db.select().from(schema.clubs).where(inArray(schema.clubs.id, [...s.clubIds])).orderBy(asc(schema.clubs.sortOrder));
}

/** المساحات المتاحة للمستخدم (للتبديل بينها) */
export async function workspacesFor(access: Access) {
  const clubs = await managedClubs(access);
  const platformStaff = access.isPlatform("dashboard.view") || access.isPlatform("applications.view");
  const otherStaff = access.isStaff && !clubs.length;
  return {
    admin: platformStaff || otherStaff,
    clubs: access.scope("clubs.members").all ? [] : clubs.map((c) => ({ id: c.id, name: c.name, color: c.color })),
    allClubs: clubs.length,
  };
}

/** الصفحة الأولى بعد الدخول حسب الدور */
export async function homeFor(access: Access) {
  if (access.isPlatform("dashboard.view")) return "/admin";
  const clubs = await managedClubs(access);
  if (clubs.length) return `/club/${clubs[0].id}`;
  // قائد مجموعة من الأعضاء: مساحته الأساسية واجهة العضو، ويصل لإدارة مجموعته من «مساحاتي»
  if (access.onlyGroupScoped) return "/app";
  // طاقم بلا لوحة مؤشرات (قائد مجموعة، مدرب...): يدخل أول قسم إداري متاح له
  return adminEntry(access) ?? "/app";
}

/** شرط: الفعالية تستهدف النادي أو أحد مجالاته أو مجموعاته */
export const clubEventCond = (clubId: string) => sql`exists (select 1 from event_targets t
  left join specializations s on t.target_type='specialization' and s.id=t.target_id
  left join group_scopes gs on t.target_type='group' and gs.group_id=t.target_id
  left join specializations gss on gs.scope_type='specialization' and gss.id=gs.scope_id
  where t.event_id = e.id and ((t.target_type='club' and t.target_id=${clubId}) or s.club_id=${clubId}
    or (gs.scope_type='club' and gs.scope_id=${clubId}) or gss.club_id=${clubId}))`;

/** شرط: النطاق (منشور) داخل النادي */
export const clubPostCond = (clubId: string) => sql`(
  (p.scope_type='club' and p.scope_id=${clubId})
  or (p.scope_type='specialization' and p.scope_id in (select id from specializations where club_id=${clubId}))
  or (p.scope_type='group' and p.scope_id in (select gs.group_id from group_scopes gs where (gs.scope_type='club' and gs.scope_id=${clubId})
      or (gs.scope_type='specialization' and gs.scope_id in (select id from specializations where club_id=${clubId})))))`;

export const clubGroupIds = (clubId: string) => rows<{ id: string }>(sql`select distinct gs.group_id as id from group_scopes gs
  where (gs.scope_type='club' and gs.scope_id=${clubId}) or (gs.scope_type='specialization' and gs.scope_id in (select id from specializations where club_id=${clubId}))`);

/** عدادات «بحاجة لقرارك» */
export async function actionCounts(clubId: string) {
  const [joinReqs, specReqs, apps, regs, posts, reports] = await Promise.all([
    num(sql`select count(*) c from memberships where club_id=${clubId} and status in ('pending','waitlist')`),
    num(sql`select count(*) c from specialization_members sm join specializations s on s.id=sm.specialization_id where s.club_id=${clubId} and sm.status='pending'`),
    num(sql`select count(*) c from membership_applications a join application_statuses st on st.key=a.status_key
      where st.outcome='pending' and (a.requested_club_id=${clubId} or a.target_club_id=${clubId})`),
    num(sql`select count(*) c from registrations r join events e on e.id=r.event_id where r.status='pending' and e.status='published' and ${clubEventCond(clubId)}`),
    num(sql`select count(*) c from posts p where p.status='pending' and ${clubPostCond(clubId)}`),
    num(sql`select count(*) c from content_reports cr join posts p on p.id=cr.entity_id where cr.entity_type='post' and cr.status='open' and ${clubPostCond(clubId)}`),
  ]);
  return { joinReqs, specReqs, apps, regs, posts, reports, total: joinReqs + specReqs + apps + regs + posts + reports };
}

export async function clubOverview(clubId: string) {
  const now = new Date();
  const d30 = new Date(now.getTime() - 30 * 86400_000);
  const d7 = new Date(now.getTime() + 7 * 86400_000);
  const activeMember = sql`exists (select 1 from memberships m where m.user_id=u.id and m.club_id=${clubId} and m.status='active')`;
  const [members, newMembers, activeRecently, attendance, upcomingCount] = await Promise.all([
    num(sql`select count(*) c from memberships where club_id=${clubId} and status='active'`),
    num(sql`select count(*) c from memberships where club_id=${clubId} and status='active' and joined_at >= ${d30}`),
    num(sql`select count(distinct u.id) c from users u where ${activeMember} and (
      exists (select 1 from attendance a where a.user_id=u.id and a.marked_at >= ${d30} and a.status in ('present','late'))
      or exists (select 1 from posts p where p.author_id=u.id and p.created_at >= ${d30})
      or exists (select 1 from comments c where c.author_id=u.id and c.created_at >= ${d30})
      or exists (select 1 from registrations r where r.user_id=u.id and r.created_at >= ${d30}))`),
    rows<{ present: number; total: number }>(sql`select count(*) filter (where a.status in ('present','late'))::int present, count(*)::int total
      from attendance a join event_components ec on ec.id=a.component_id join events e on e.id=ec.event_id where ${clubEventCond(clubId)}`),
    num(sql`select count(*) c from events e where e.status='published' and e.start_at >= ${now} and ${clubEventCond(clubId)}`),
  ]);
  const att = attendance[0];
  const week = await rows<{ id: string; title: string; start_at: string; component_id: string; component: string; event_title: string; regs: number; marked: number; location: string | null; online_url: string | null }>(sql`
    select e.id, e.title event_title, ec.id component_id, ec.title component, coalesce(ec.start_at, e.start_at) start_at, coalesce(ec.location, e.location) location, coalesce(ec.online_url, e.online_url) online_url, e.title,
      (select count(*)::int from registrations r where r.event_id=e.id and r.status='confirmed' and (r.component_id is null or r.component_id=ec.id)) regs,
      (select count(*)::int from attendance a where a.component_id=ec.id) marked
    from event_components ec join events e on e.id=ec.event_id
    where e.status in ('published','closed') and coalesce(ec.start_at, e.start_at) between ${new Date(now.getTime() - 3 * 86400_000)} and ${d7} and ${clubEventCond(clubId)}
    order by coalesce(ec.start_at, e.start_at) limit 12`);
  const specs = await clubSpecStats(clubId);
  const top = await rows<{ id: string; full_name: string; avatar_url: string | null; points: number }>(sql`
    select u.id, u.full_name, u.avatar_url, coalesce(sum(pt.points),0)::int points from users u
    join memberships m on m.user_id=u.id and m.club_id=${clubId} and m.status='active'
    left join point_transactions pt on pt.user_id=u.id group by u.id order by points desc, u.full_name limit 5`);
  const growth = await rows<{ x: string; y: number }>(sql`
    with months as (select generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m)
    select to_char(m, 'YYYY/MM') x, (select count(*)::int from memberships ms where ms.club_id=${clubId} and ms.status='active' and ms.joined_at < m + interval '1 month') y from months order by m`);
  const gender = await rows<{ x: string; y: number }>(sql`select case p.gender when 'male' then 'ذكور' when 'female' then 'إناث' else 'غير محدد' end x, count(*)::int y
    from memberships m left join member_profiles p on p.user_id=m.user_id where m.club_id=${clubId} and m.status='active' group by 1 order by 2 desc`);
  const ages = await rows<{ x: string; y: number }>(sql`select case when a < 12 then 'أقل من 12' when a < 15 then '12–14' when a < 18 then '15–17' when a < 23 then '18–22' else '23 فأكثر' end x, count(*)::int y, min(a) mn
    from (select date_part('year', age(p.birth_date)) a from memberships m join member_profiles p on p.user_id=m.user_id where m.club_id=${clubId} and m.status='active' and p.birth_date is not null) t group by 1 order by mn`);
  const inactive = await rows<{ id: string; full_name: string; avatar_url: string | null; joined_at: string }>(sql`
    select u.id, u.full_name, u.avatar_url, m.joined_at from users u join memberships m on m.user_id=u.id and m.club_id=${clubId} and m.status='active'
    where m.joined_at < ${d30}
      and not exists (select 1 from attendance a where a.user_id=u.id and a.marked_at >= ${d30})
      and not exists (select 1 from posts p where p.author_id=u.id and p.created_at >= ${d30})
      and not exists (select 1 from registrations r where r.user_id=u.id and r.created_at >= ${d30})
    order by m.joined_at limit 6`);
  return {
    kpi: { members, newMembers, activeRecently, activeRate: members ? Math.round((activeRecently / members) * 100) : null, attendanceRate: att?.total ? Math.round((att.present / att.total) * 100) : null, upcomingCount },
    week, specs, top, growth, gender, ages, inactive,
  };
}

/** أعضاء النادي مع مؤشرات مختصرة */
export async function clubMembers(clubId: string, f: { q?: string; status?: string; spec?: string; gender?: string }) {
  const conds: SQL[] = [sql`m.club_id = ${clubId}`];
  if (f.status) conds.push(sql`m.status = ${f.status}`);
  if (f.gender) conds.push(sql`p.gender = ${f.gender}`);
  if (f.q) conds.push(sql`(u.full_name ilike ${"%" + f.q + "%"} or u.email ilike ${"%" + f.q + "%"})`);
  if (f.spec) conds.push(sql`exists (select 1 from specialization_members sm where sm.user_id=u.id and sm.specialization_id=${f.spec} and sm.status='active')`);
  return rows<{ id: string; full_name: string; email: string; avatar_url: string | null; birth_date: string | null; gender: string | null; city: string | null; status: string; joined_at: string; notes: string | null;
    specs: string | null; points: number; attended: number; marked: number; last_active: string | null }>(sql`
    select u.id, u.full_name, u.email, u.avatar_url, p.birth_date, p.gender, p.city, m.status, m.joined_at, m.notes,
      (select string_agg(s.name, '، ' order by s.name) from specialization_members sm join specializations s on s.id=sm.specialization_id where sm.user_id=u.id and s.club_id=${clubId} and sm.status='active') specs,
      (select coalesce(sum(points),0)::int from point_transactions pt where pt.user_id=u.id) points,
      (select count(*)::int from attendance a where a.user_id=u.id and a.status in ('present','late')) attended,
      (select count(*)::int from attendance a where a.user_id=u.id) marked,
      greatest((select max(a.marked_at) from attendance a where a.user_id=u.id), (select max(po.created_at) from posts po where po.author_id=u.id), (select max(r.created_at) from registrations r where r.user_id=u.id)) last_active
    from memberships m join users u on u.id=m.user_id left join member_profiles p on p.user_id=u.id
    where ${sql.join(conds, sql` and `)} order by m.status, u.full_name limit 500`);
}

export async function clubSpecs(clubId: string) {
  return db.select().from(schema.specializations).where(eq(schema.specializations.clubId, clubId)).orderBy(asc(schema.specializations.sortOrder));
}

/** قائمة المساحات للمبدّل. current: "admin" | "app" | معرّف النادي */
export async function spacesFor(access: Access, current: string) {
  const w = await workspacesFor(access);
  const list: { href: string; label: string; icon: "Shield" | "Building" | "LayoutGrid"; color?: string | null; current?: boolean }[] = [];
  const entry = adminEntry(access);
  if (w.admin && entry) list.push({ href: entry, label: "لوحة الإدارة", icon: "Shield", color: "#0B1F3A", current: current === "admin" });
  for (const c of w.clubs) list.push({ href: `/club/${c.id}`, label: c.name, icon: "Building", color: c.color ?? "#1D4ED8", current: current === c.id });
  list.push({ href: "/app", label: "واجهة العضو", icon: "LayoutGrid", color: "#0E9FB0", current: current === "app" });
  return list;
}

/** المجالات مع مؤشرات نشاطها */
export async function clubSpecStats(clubId: string) {
  const d30 = new Date(Date.now() - 30 * 86400_000);
  return rows<{ id: string; name: string; color: string | null; icon: string | null; active: boolean; supervisor: string | null; members: number; pending: number; groups: number; events30: number; posts30: number }>(sql`
    select s.id, s.name, s.color, s.icon, s.active, u.full_name supervisor,
      (select count(*)::int from specialization_members sm where sm.specialization_id=s.id and sm.status='active') members,
      (select count(*)::int from specialization_members sm where sm.specialization_id=s.id and sm.status='pending') pending,
      (select count(distinct gs.group_id)::int from group_scopes gs where gs.scope_type='specialization' and gs.scope_id=s.id) groups,
      (select count(distinct t.event_id)::int from event_targets t join events e on e.id=t.event_id where t.target_type='specialization' and t.target_id=s.id and e.start_at >= ${d30}) events30,
      (select count(*)::int from posts p where p.scope_type='specialization' and p.scope_id=s.id and p.created_at >= ${d30}) posts30
    from specializations s left join users u on u.id=s.supervisor_user_id where s.club_id=${clubId} order by s.sort_order, s.name`);
}

/** مجموعات النادي (مباشرة أو عبر مجالاته) */
export async function clubGroups(clubId: string) {
  return rows<{ id: string; name: string; description: string | null; active: boolean; leader: string | null; members: number; invited: number; scopes: string | null; posts30: number }>(sql`
    select g.id, g.name, g.description, g.active, u.full_name leader,
      (select count(*)::int from group_members gm where gm.group_id=g.id and gm.status='active') members,
      (select count(*)::int from group_members gm where gm.group_id=g.id and gm.status='invited') invited,
      (select string_agg(coalesce(c.name, s.name), '، ') from group_scopes gs left join clubs c on gs.scope_type='club' and c.id=gs.scope_id left join specializations s on gs.scope_type='specialization' and s.id=gs.scope_id where gs.group_id=g.id) scopes,
      (select count(*)::int from posts p where p.scope_type='group' and p.scope_id=g.id and p.created_at >= now() - interval '30 days') posts30
    from groups g left join users u on u.id=g.leader_user_id
    where g.id in (select distinct gs.group_id from group_scopes gs where (gs.scope_type='club' and gs.scope_id=${clubId})
      or (gs.scope_type='specialization' and gs.scope_id in (select id from specializations where club_id=${clubId})))
    order by g.active desc, g.name`);
}
