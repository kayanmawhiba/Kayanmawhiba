import { sql, type SQL } from "drizzle-orm";
import { db } from "../db";
import type { Access } from "../rbac";

export type Filters = { clubId?: string | null; specId?: string | null; from: Date; to: Date };

/** نطاق الأندية المسموح للمستخدم (null = الكل) */
export function allowedClubs(access: Access, perm: "dashboard.view" | "reports.view" = "dashboard.view") {
  const s = access.scope(perm);
  return s.all ? null : [...s.clubIds];
}

const rows = async <T,>(q: SQL) => (await db.execute(q)).rows as T[];
const one = async (q: SQL) => Number((await db.execute(q)).rows[0]?.c ?? 0);

/** شرط عضو ضمن النطاق المفلتر (نادٍ/مجال/أندية مسموحة) */
export function memberScope(f: Filters, clubs: string[] | null, alias = "u.id") {
  const parts: SQL[] = [];
  if (f.specId) parts.push(sql`exists (select 1 from specialization_members sm where sm.user_id = ${sql.raw(alias)} and sm.specialization_id = ${f.specId} and sm.status='active')`);
  else if (f.clubId) parts.push(sql`exists (select 1 from memberships m where m.user_id = ${sql.raw(alias)} and m.club_id = ${f.clubId} and m.status='active')`);
  else if (clubs) parts.push(clubs.length ? sql`exists (select 1 from memberships m where m.user_id = ${sql.raw(alias)} and m.club_id in ${clubs} and m.status='active')` : sql`false`);
  return parts.length ? sql`and ${sql.join(parts, sql` and `)}` : sql``;
}
export function eventScope(f: Filters, clubs: string[] | null) {
  if (f.specId) return sql`and exists (select 1 from event_targets t where t.event_id = e.id and t.target_type='specialization' and t.target_id=${f.specId})`;
  const ids = f.clubId ? [f.clubId] : clubs;
  if (!ids) return sql``;
  if (!ids.length) return sql`and false`;
  return sql`and exists (select 1 from event_targets t left join specializations s on t.target_type='specialization' and s.id=t.target_id
    where t.event_id = e.id and ((t.target_type='club' and t.target_id in ${ids}) or s.club_id in ${ids}))`;
}

export async function dashboardData(f: Filters, clubs: string[] | null) {
  const ms = memberScope(f, clubs);
  const es = eventScope(f, clubs);
  const appScope = f.clubId ? sql`and (a.requested_club_id = ${f.clubId} or a.target_club_id = ${f.clubId})` : clubs ? (clubs.length ? sql`and (a.requested_club_id in ${clubs} or a.target_club_id in ${clubs})` : sql`and false`) : sql``;
  const period = (col: string) => sql`${sql.raw(col)} between ${f.from} and ${f.to}`;

  const [totalMembers, activeMembers, newApps, pendingApps, acceptedApps, clubsCount, specsCount, eventsCount, regs, attendance, posts] = await Promise.all([
    one(sql`select count(*)::int c from users u where u.status='active' and exists (select 1 from member_profiles p where p.user_id=u.id)
      and exists (select 1 from user_roles ur join roles r on r.id=ur.role_id where ur.user_id=u.id and r.key='member') ${ms}`),
    one(sql`select count(*)::int c from users u where u.status='active' ${ms} and (
      exists (select 1 from attendance a where a.user_id=u.id and a.status in ('present','late') and ${period("a.marked_at")})
      or exists (select 1 from posts p where p.author_id=u.id and ${period("p.created_at")})
      or exists (select 1 from comments c where c.author_id=u.id and ${period("c.created_at")})
      or exists (select 1 from registrations r where r.user_id=u.id and ${period("r.created_at")}))`),
    one(sql`select count(*)::int c from membership_applications a where ${period("a.created_at")} ${appScope}`),
    one(sql`select count(*)::int c from membership_applications a join application_statuses s on s.key=a.status_key where s.outcome='pending' ${appScope}`),
    one(sql`select count(*)::int c from membership_applications a join application_statuses s on s.key=a.status_key where s.outcome='accept' and ${period("a.reviewed_at")} ${appScope}`),
    one(clubs && !f.clubId ? sql`select count(*)::int c from clubs where active and id in ${clubs.length ? clubs : ["00000000-0000-0000-0000-000000000000"]}` : sql`select count(*)::int c from clubs where active ${f.clubId ? sql`and id=${f.clubId}` : sql``}`),
    one(sql`select count(*)::int c from specializations s where s.active ${f.specId ? sql`and s.id=${f.specId}` : f.clubId ? sql`and s.club_id=${f.clubId}` : clubs ? (clubs.length ? sql`and s.club_id in ${clubs}` : sql`and false`) : sql``}`),
    one(sql`select count(*)::int c from events e where e.status in ('published','closed','archived') and (${period("e.start_at")} or (e.start_at > now() and ${f.to} >= now() - interval '1 day')) ${es}`),
    one(sql`select count(*)::int c from registrations r join events e on e.id=r.event_id where r.status='confirmed' and ${period("r.created_at")} ${es}`),
    rows<{ present: number; total: number }>(sql`select count(*) filter (where a.status in ('present','late'))::int present, count(*)::int total
      from attendance a join event_components c on c.id=a.component_id join events e on e.id=c.event_id where ${period("a.marked_at")} ${es}`),
    one(sql`select count(*)::int c from posts p join users u on u.id=p.author_id where p.status='published' and ${period("p.created_at")} ${ms}`),
  ]);
  const att = attendance[0] ?? { present: 0, total: 0 };

  const [appsTrend, byClub, byType, eventAttendance, byCommunity, byGender] = await Promise.all([
    rows<{ x: string; y: number }>(sql`select to_char(date_trunc('week', a.created_at), 'MM/DD') x, count(*)::int y from membership_applications a
      where ${period("a.created_at")} ${appScope} group by date_trunc('week', a.created_at) order by date_trunc('week', a.created_at)`),
    rows<{ x: string; y: number }>(sql`select c.name x, count(m.id)::int y from clubs c left join memberships m on m.club_id=c.id and m.status='active'
      where c.active ${clubs ? (clubs.length ? sql`and c.id in ${clubs}` : sql`and false`) : sql``} group by c.id, c.name, c.sort_order order by c.sort_order`),
    rows<{ x: string; y: number }>(sql`select coalesce(t.name,'بدون نوع') x, count(*)::int y from events e left join event_types t on t.id=e.type_id
      where e.status <> 'draft' and ${period("e.start_at")} ${es} group by t.name order by y desc limit 10`),
    rows<{ x: string; y: number }>(sql`select left(e.title, 28) x, round(100.0 * count(*) filter (where a.status in ('present','late')) / nullif(count(*),0))::int y
      from attendance a join event_components c on c.id=a.component_id join events e on e.id=c.event_id where ${period("a.marked_at")} ${es}
      group by e.id, e.title order by max(a.marked_at) desc limit 8`),
    rows<{ name: string; kind: string; c: number }>(sql`select c.name, c.kind, count(m.id)::int c from clubs c left join memberships m on m.club_id=c.id and m.status='active'
      where c.active ${clubs ? (clubs.length ? sql`and c.id in ${clubs}` : sql`and false`) : sql``} group by c.id order by c.sort_order`),
    rows<{ x: string; y: number }>(sql`select case p.gender when 'male' then 'ذكور' when 'female' then 'إناث' else 'غير محدد' end x, count(*)::int y
      from users u join member_profiles p on p.user_id=u.id where u.status='active' and exists (select 1 from user_roles ur join roles r on r.id=ur.role_id where ur.user_id=u.id and r.key='member') ${ms} group by 1`),
  ]);

  return {
    kpi: { totalMembers, activeMembers, newApps, pendingApps, acceptedApps, clubsCount, specsCount, eventsCount, regs, posts,
      attendanceRate: att.total ? Math.round((att.present / att.total) * 100) : null,
      engagementRate: totalMembers ? Math.round((activeMembers / totalMembers) * 100) : null },
    appsTrend, byClub, byType, eventAttendance, byCommunity, byGender,
  };
}

export function parseFilters(sp: { club?: string; spec?: string; from?: string; to?: string; range?: string }): Filters {
  const to = sp.to ? new Date(sp.to + "T23:59:59+03:00") : new Date();
  const days = Number(sp.range ?? 90);
  const from = sp.from ? new Date(sp.from + "T00:00:00+03:00") : new Date(to.getTime() - (Number.isFinite(days) ? days : 90) * 86400_000);
  return { clubId: sp.club || null, specId: sp.spec || null, from, to };
}
