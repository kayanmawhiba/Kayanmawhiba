import { and, desc, eq, ilike, sql, type SQL } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { PageHeader, Pager, TableWrap, Empty } from "@/components/ui";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "سجل العمليات" };
const PER = 50;

export default async function AuditAdmin({ searchParams }: { searchParams: Promise<{ q?: string; entity?: string; page?: string }> }) {
  const sp = await searchParams;
  await requirePermission("audit.view");
  const page = Math.max(1, Number(sp.page ?? 1));
  const conds: SQL[] = [];
  if (sp.q) conds.push(ilike(schema.auditLogs.action, `%${sp.q}%`));
  if (sp.entity) conds.push(eq(schema.auditLogs.entityType, sp.entity));
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [{ c }], entities] = await Promise.all([
    db.select({ l: schema.auditLogs, actor: schema.users.fullName }).from(schema.auditLogs).leftJoin(schema.users, eq(schema.users.id, schema.auditLogs.actorId)).where(where).orderBy(desc(schema.auditLogs.createdAt)).limit(PER).offset((page - 1) * PER),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.auditLogs).where(where),
    db.selectDistinct({ e: schema.auditLogs.entityType }).from(schema.auditLogs),
  ]);
  const qs = new URLSearchParams(Object.entries({ q: sp.q, entity: sp.entity }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader title="سجل العمليات" subtitle={`${c} عملية مسجلة — كل تعديل إداري يُسجَّل مع المنفذ والوقت`} />
      <form className="card mb-4 flex flex-wrap gap-3 p-4">
        <input name="q" defaultValue={sp.q} placeholder="بحث في نوع العملية (مثال: role.grant)" dir="ltr" className="input min-w-52 flex-1" />
        <select name="entity" defaultValue={sp.entity ?? ""} className="input w-auto"><option value="">كل الكيانات</option>{entities.map((e) => <option key={e.e} value={e.e}>{e.e}</option>)}</select>
        <button className="btn-primary">تصفية</button>
      </form>
      {rows.length === 0 ? <Empty title="لا توجد عمليات" icon="FileClock" /> : (
        <TableWrap><table className="table"><thead><tr><th>الوقت</th><th>المنفذ</th><th>العملية</th><th>الكيان</th><th>التفاصيل</th></tr></thead><tbody>
          {rows.map(({ l, actor }) => <tr key={l.id}>
            <td className="whitespace-nowrap text-xs">{fmtDateTime(l.createdAt)}</td><td>{actor ?? "النظام"}</td>
            <td><code className="text-xs" dir="ltr">{l.action}</code></td><td className="text-xs"><span dir="ltr">{l.entityType}{l.entityId ? ` · ${l.entityId.slice(0, 8)}` : ""}</span></td>
            <td className="max-w-80"><code className="line-clamp-2 break-all text-[11px] text-muted" dir="ltr">{Object.keys(l.data).length ? JSON.stringify(l.data) : ""}</code></td>
          </tr>)}
        </tbody></table></TableWrap>)}
      <Pager page={page} total={c} perPage={PER} base={`/admin/audit?${qs}`} />
    </div>
  );
}
