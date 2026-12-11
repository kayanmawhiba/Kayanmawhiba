import { sql } from "drizzle-orm";
import { db } from "../db";
import { eventScope, memberScope, type Filters } from "./analytics";

export type Report = { key: string; title: string; description: string; columns: { key: string; label: string }[]; rows: Record<string, unknown>[] };
export const REPORT_KEYS = ["members", "applications", "events", "specializations", "diagnostics"] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];

const q = async (s: ReturnType<typeof sql>) => (await db.execute(s)).rows as Record<string, unknown>[];

/** التقارير التشغيلية — كلها مقيدة بنطاق صلاحيات المستخدم (clubs = null يعني الكل) */
export async function buildReport(key: ReportKey, f: Filters, clubs: string[] | null, limit = 5000): Promise<Report> {
  const period = (col: string) => sql`${sql.raw(col)} between ${f.from} and ${f.to}`;
  switch (key) {
    case "members": return {
      key, title: "تقرير الأعضاء", description: "بيانات الأعضاء وعضوياتهم ومجالاتهم ونقاطهم (ضمن النادي/المجال المحدد)",
      columns: [["full_name", "الاسم"], ["email", "البريد"], ["phone", "الجوال"], ["gender", "الجنس"], ["age", "العمر"], ["city", "المدينة"], ["clubs", "الأندية والمجتمعات"], ["specs", "المجالات"], ["points", "النقاط"], ["status", "الحالة"], ["created", "تاريخ التسجيل"]].map(([k, l]) => ({ key: k, label: l })),
      rows: await q(sql`select u.full_name, u.email, u.phone, case p.gender when 'male' then 'ذكر' when 'female' then 'أنثى' end gender,
        date_part('year', age(p.birth_date))::int age, p.city,
        (select string_agg(c.name, '، ') from memberships m join clubs c on c.id=m.club_id where m.user_id=u.id and m.status='active') clubs,
        (select string_agg(s.name, '، ') from specialization_members sm join specializations s on s.id=sm.specialization_id where sm.user_id=u.id and sm.status='active') specs,
        coalesce((select sum(points) from point_transactions t where t.user_id=u.id),0)::int points,
        case u.status::text when 'active' then 'نشط' when 'suspended' then 'معلّق' else u.status::text end status, to_char(u.created_at at time zone 'Asia/Riyadh','YYYY-MM-DD') created
        from users u join member_profiles p on p.user_id=u.id
        where u.status <> 'deleted' and exists (select 1 from user_roles ur join roles r on r.id=ur.role_id where ur.user_id=u.id and r.key='member') ${memberScope(f, clubs)}
        order by u.created_at desc limit ${limit}`),
    };
    case "applications": {
      const appScope = f.clubId ? sql`and (a.requested_club_id = ${f.clubId} or a.target_club_id = ${f.clubId})` : clubs ? (clubs.length ? sql`and (a.requested_club_id in ${clubs} or a.target_club_id in ${clubs})` : sql`and false`) : sql``;
      return {
        key, title: "تقرير طلبات العضوية", description: "الطلبات المقدمة خلال الفترة وحالاتها وقرارات التوجيه",
        columns: [["full_name", "المتقدم"], ["status", "الحالة"], ["requested", "الجهة المطلوبة"], ["target", "جهة التوجيه"], ["reason", "سبب القرار"], ["created", "تاريخ التقديم"], ["reviewed", "تاريخ القرار"]].map(([k, l]) => ({ key: k, label: l })),
        rows: await q(sql`select u.full_name, s.name status, rc.name requested, tc.name target, a.decision_reason reason,
          to_char(a.created_at at time zone 'Asia/Riyadh','YYYY-MM-DD') created, to_char(a.reviewed_at at time zone 'Asia/Riyadh','YYYY-MM-DD') reviewed
          from membership_applications a join users u on u.id=a.user_id join application_statuses s on s.key=a.status_key
          left join clubs rc on rc.id=a.requested_club_id left join clubs tc on tc.id=a.target_club_id
          where ${period("a.created_at")} ${appScope} order by a.created_at desc limit ${limit}`),
      };
    }
    case "events": return {
      key, title: "تقرير الفعاليات والحضور", description: "الفعاليات خلال الفترة: التسجيلات والمكونات ونسب الحضور والشهادات",
      columns: [["title", "الفعالية"], ["type", "النوع"], ["structure", "الطبيعة"], ["status", "الحالة"], ["start", "البداية"], ["components", "المكونات"], ["registrations", "المسجلون"], ["attendance_rate", "نسبة الحضور %"], ["certificates", "الشهادات"]].map(([k, l]) => ({ key: k, label: l })),
      rows: await q(sql`select e.title, t.name type, case e.structure when 'single' then 'بمكون واحد' when 'extended' then 'ممتدة' else 'مركبة' end structure,
        case e.status when 'draft' then 'مسودة' when 'published' then 'منشورة' when 'closed' then 'مغلقة' when 'cancelled' then 'ملغاة' else 'مؤرشفة' end status,
        to_char(e.start_at at time zone 'Asia/Riyadh','YYYY-MM-DD') start,
        (select count(*)::int from event_components c where c.event_id=e.id) components,
        (select count(distinct r.user_id)::int from registrations r where r.event_id=e.id and r.status='confirmed') registrations,
        (select round(100.0 * count(*) filter (where a.status in ('present','late')) / nullif(count(*),0))::int from attendance a join event_components c on c.id=a.component_id where c.event_id=e.id) attendance_rate,
        (select count(*)::int from certificates ce where ce.event_id=e.id) certificates
        from events e left join event_types t on t.id=e.type_id
        where (e.start_at is null or ${period("e.start_at")}) ${eventScope(f, clubs)} order by e.start_at desc nulls last limit ${limit}`),
    };
    case "specializations": return {
      key, title: "تقرير المجالات التخصصية", description: "أعضاء ومجموعات وفعاليات ومشروعات كل مجال",
      columns: [["club", "النادي"], ["name", "المجال"], ["members", "الأعضاء"], ["groups", "المجموعات"], ["events", "الفعاليات"], ["projects", "المشروعات"]].map(([k, l]) => ({ key: k, label: l })),
      rows: await q(sql`select c.name club, s.name,
        (select count(*)::int from specialization_members m where m.specialization_id=s.id and m.status='active') members,
        (select count(*)::int from group_scopes g where g.scope_type='specialization' and g.scope_id=s.id) groups,
        (select count(*)::int from event_targets t where t.target_type='specialization' and t.target_id=s.id) events,
        (select count(*)::int from projects p where p.specialization_id=s.id) projects
        from specializations s join clubs c on c.id=s.club_id
        where true ${f.specId ? sql`and s.id=${f.specId}` : f.clubId ? sql`and s.club_id=${f.clubId}` : clubs ? (clubs.length ? sql`and s.club_id in ${clubs}` : sql`and false`) : sql``}
        order by c.sort_order, s.sort_order limit ${limit}`),
    };
    case "diagnostics": return {
      key, title: "تقرير الميول (الاختبارات التشخيصية)", description: "متوسط درجة كل اهتمام لدى من أكملوا الاختبار خلال الفترة — أداة توجيه وليست تشخيصاً نهائياً",
      columns: [["interest", "الاهتمام"], ["participants", "عدد المشاركين"], ["avg_score", "متوسط الدرجة %"], ["high", "مرتفع (≥70%)"]].map(([k, l]) => ({ key: k, label: l })),
      rows: await q(sql`select i.name interest, count(*)::int participants, round(avg((r.scores->>i.id::text)::numeric))::int avg_score,
        count(*) filter (where (r.scores->>i.id::text)::numeric >= 70)::int high
        from diagnostic_results r join users u on u.id=r.user_id cross join interests i
        where r.scores ? i.id::text and ${period("r.completed_at")} ${memberScope(f, clubs)}
        group by i.id, i.name, i.sort_order order by avg_score desc nulls last`),
    };
  }
}
