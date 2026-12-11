import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { Plus } from "lucide-react";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, DynIcon, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "مجموعات الاهتمام" };
export default async function SpecsAdmin({ searchParams }: { searchParams: Promise<{ club?: string }> }) {
  const { club } = await searchParams;
  const { access } = await requirePermission("specializations.manage");
  const scope = access.scope("specializations.manage");
  const rows = await db.select({ s: schema.specializations, club: schema.clubs.name, sup: schema.users.fullName,
    members: sql<number>`(select count(*) from specialization_members m where m.specialization_id = ${schema.specializations.id} and m.status='active')::int`,
    pending: sql<number>`(select count(*) from specialization_members m where m.specialization_id = ${schema.specializations.id} and m.status='pending')::int`,
    groups: sql<number>`(select count(*) from group_scopes g where g.scope_type='specialization' and g.scope_id = ${schema.specializations.id})::int` })
    .from(schema.specializations).innerJoin(schema.clubs, eq(schema.clubs.id, schema.specializations.clubId)).leftJoin(schema.users, eq(schema.users.id, schema.specializations.supervisorUserId))
    .orderBy(asc(schema.clubs.sortOrder), asc(schema.specializations.sortOrder));
  const visible = rows.filter((r) => (scope.all || scope.specIds.has(r.s.id)) && (!club || r.s.clubId === club));
  const clubs = [...new Map(rows.map((r) => [r.s.clubId, r.club])).entries()];
  const canCreate = scope.all || scope.clubIds.size > 0;
  return (
    <div>
      <PageHeader title="مجموعات الاهتمام" subtitle="مجموعات اهتمام قابلة للإضافة والتعديل والإيقاف داخل كل مجتمع" actions={canCreate && <Link href="/admin/specializations/new" className="btn-primary"><Plus className="size-4" />مجموعة اهتمام جديدة</Link>} />
      <div className="mb-4 flex flex-wrap gap-2"><Link href="?" className={`chip px-3 py-1 ${!club ? "bg-navy-900 text-white" : "bg-surface border border-line"}`}>كل المجتمعات</Link>{clubs.map(([id, n]) => <Link key={id} href={`?club=${id}`} className={`chip px-3 py-1 ${club === id ? "bg-navy-900 text-white" : "bg-surface border border-line"}`}>{n}</Link>)}</div>
      {visible.length === 0 ? <Empty title="لا توجد مجموعات اهتمام" icon="Shapes" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visible.map(({ s, club: cn, sup, members, pending, groups }) => (
          <Link key={s.id} href={`/admin/specializations/${s.id}`} className="card card-hover p-5">
            <div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-6" /></span>
              <div className="flex-1"><div className="font-bold">{s.name}</div><div className="text-xs text-muted">{cn}</div></div>{!s.active && <Badge tone="red">موقوف</Badge>}{pending > 0 && <Badge tone="amber">{pending} طلب</Badge>}</div>
            <div className="mt-4 flex justify-between text-xs text-muted"><span>المشرف: {sup ?? "—"}</span><span>{members} عضو · {groups} مجموعة</span></div>
          </Link>))}</div>
      )}
    </div>
  );
}
