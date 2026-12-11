import Link from "next/link";
import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { Plus } from "lucide-react";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Empty, PageHeader, TableWrap, statusTone } from "@/components/ui";
import { EVENT_STATUS, EVENT_STRUCTURE } from "@/lib/labels";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "إدارة الفعاليات" };

export default async function EventsAdmin({ searchParams }: { searchParams: Promise<{ status?: string; type?: string; q?: string }> }) {
  const sp = await searchParams;
  const { access, user } = await requirePermission("events.attendance");
  const s = access.scope("events.attendance");
  const conds: SQL[] = [];
  if (sp.status) conds.push(eq(schema.events.status, sp.status));
  if (sp.type) conds.push(eq(schema.events.typeId, sp.type));
  if (sp.q) conds.push(sql`${schema.events.title} ilike ${"%" + sp.q + "%"}`);
  if (!s.all) {
    const clubs = [...s.clubIds], specs = [...s.specIds], groups = [...s.groupIds], evs = [...s.eventIds];
    conds.push(sql`(${schema.events.createdBy} = ${user.id}
      ${evs.length ? sql`or ${schema.events.id} in ${evs}` : sql``}
      or exists (select 1 from event_components c where c.event_id = ${schema.events.id} and c.presenter_user_id = ${user.id})
      or exists (select 1 from event_targets t where t.event_id = ${schema.events.id} and (
        ${clubs.length ? sql`(t.target_type='club' and t.target_id in ${clubs})` : sql`false`}
        or ${specs.length ? sql`(t.target_type='specialization' and t.target_id in ${specs})` : sql`false`}
        or ${groups.length ? sql`(t.target_type='group' and t.target_id in ${groups})` : sql`false`})))`);
  }
  const rows = await db.select({ e: schema.events, t: schema.eventTypes,
    comps: sql<number>`(select count(*) from event_components c where c.event_id=${schema.events.id})::int`,
    regs: sql<number>`(select count(*) from registrations r where r.event_id=${schema.events.id} and r.status='confirmed')::int`,
    pending: sql<number>`(select count(*) from registrations r where r.event_id=${schema.events.id} and r.status='pending')::int`,
    targets: sql<string>`(select string_agg(case t.target_type when 'all' then 'الجميع' else coalesce(c.name, s.name, g.name) end, '، ') from event_targets t left join clubs c on t.target_type='club' and c.id=t.target_id left join specializations s on t.target_type='specialization' and s.id=t.target_id left join groups g on t.target_type='group' and g.id=t.target_id where t.event_id=${schema.events.id})` })
    .from(schema.events).leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId)).where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(schema.events.startAt)).limit(200);
  const types = await db.select().from(schema.eventTypes).orderBy(schema.eventTypes.sortOrder);
  return (
    <div>
      <PageHeader title="إدارة الفعاليات" subtitle="نظام موحد للمحاضرات والورش والبرامج والملتقيات والمسابقات" actions={access.any("events.manage") && <Link href="/admin/events/new" className="btn-primary"><Plus className="size-4" />فعالية جديدة</Link>} />
      <form className="card mb-4 flex flex-wrap gap-3 p-4">
        <input name="q" defaultValue={sp.q} className="input min-w-52 flex-1" placeholder="بحث بالعنوان" />
        <select name="status" defaultValue={sp.status ?? ""} className="input w-auto"><option value="">كل الحالات</option>{Object.entries(EVENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select name="type" defaultValue={sp.type ?? ""} className="input w-auto"><option value="">كل الأنواع</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <button className="btn-primary">تصفية</button>
      </form>
      {rows.length === 0 ? <Empty title="لا توجد فعاليات" icon="CalendarDays" /> : (
        <TableWrap><table className="table"><thead><tr><th>الفعالية</th><th>النوع / الطبيعة</th><th>النطاق</th><th>الموعد</th><th>المسجلون</th><th>الحالة</th></tr></thead><tbody>
          {rows.map(({ e, t, comps, regs, pending, targets }) => (
            <tr key={e.id}><td><Link href={`/admin/events/${e.id}`} className="font-medium text-brand-600">{e.title}</Link><div className="text-xs text-muted">{comps} مكون</div></td>
              <td>{t && <Badge color={t.color}>{t.name}</Badge>}<div className="mt-1 text-xs text-muted">{EVENT_STRUCTURE[e.structure]}</div></td>
              <td className="max-w-52 text-xs">{targets}</td><td className="text-xs">{fmtDateTime(e.startAt)}</td>
              <td>{regs}{e.capacity ? `/${e.capacity}` : ""}{pending > 0 && <Badge tone="amber" className="ms-1">{pending} بانتظار</Badge>}</td>
              <td><Badge tone={statusTone(e.status)}>{EVENT_STATUS[e.status]}</Badge></td></tr>))}
        </tbody></table></TableWrap>
      )}
    </div>
  );
}
