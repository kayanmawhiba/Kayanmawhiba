import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Empty, PageHeader, TableWrap, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { reviewProject } from "@/app/actions/admin/structure";
import { PROJECT_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "إدارة المشروعات" };

export default async function ProjectsAdmin({ searchParams }: { searchParams: Promise<{ status?: string; group?: string }> }) {
  const sp = await searchParams;
  const { access } = await requirePermission("projects.manage");
  const scope = access.scope("projects.manage");
  const rows = await db.select({ p: schema.projects, owner: schema.users.fullName, g: schema.specializations, members: sql<number>`(select count(*)::int from project_members pm where pm.project_id = ${schema.projects.id})` })
    .from(schema.projects).innerJoin(schema.users, eq(schema.users.id, schema.projects.ownerId)).leftJoin(schema.specializations, eq(schema.specializations.id, schema.projects.specializationId))
    .orderBy(desc(schema.projects.updatedAt));
  const inScope = rows.filter((r) => scope.all || (r.g && (scope.specIds.has(r.g.id) || scope.clubIds.has(r.g.clubId))));
  const list = inScope.filter((r) => (!sp.status || r.p.status === sp.status) && (!sp.group || r.g?.id === sp.group));
  const groups = [...new Map(inScope.filter((r) => r.g).map((r) => [r.g!.id, r.g!.name])).entries()];
  const counts = Object.fromEntries(Object.keys(PROJECT_STATUS).map((k) => [k, inScope.filter((r) => r.p.status === k).length]));
  const chip = (on: boolean) => `chip px-3 py-1 ${on ? "bg-navy-900 text-white" : "bg-surface border border-line"}`;
  return (
    <div>
      <PageHeader title="إدارة المشروعات" subtitle="متابعة مشروعات الأعضاء في مجموعات الاهتمام واعتمادها" />
      <div className="mb-3 flex flex-wrap gap-2">
        <Link href={`?${sp.group ? `group=${sp.group}` : ""}`} className={chip(!sp.status)}>الكل ({inScope.length})</Link>
        {Object.entries(PROJECT_STATUS).map(([k, v]) => <Link key={k} href={`?status=${k}${sp.group ? `&group=${sp.group}` : ""}`} className={chip(sp.status === k)}>{v} ({counts[k]})</Link>)}
      </div>
      {groups.length > 1 && <form className="mb-4"><input type="hidden" name="status" value={sp.status ?? ""} /><select name="group" defaultValue={sp.group ?? ""} className="input max-w-xs" aria-label="المجموعة"><option value="">كل المجموعات</option>{groups.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select> <button className="btn-outline btn-sm">تصفية</button></form>}
      {list.length === 0 ? <Empty title="لا توجد مشروعات" icon="Rocket" /> : (
        <TableWrap><table className="table"><thead><tr><th>المشروع</th><th>صاحبه</th><th>المجموعة</th><th>المشاركون</th><th>آخر تحديث</th><th>الحالة</th></tr></thead><tbody>
          {list.map(({ p, owner, g, members }) => (
            <tr key={p.id}>
              <td><b>{p.title}</b><div className="line-clamp-1 max-w-xs text-xs text-muted">{p.description}</div></td>
              <td><Link href={`/admin/members/${p.ownerId}`} className="text-brand-600">{owner}</Link></td>
              <td>{g ? <Link href={`/admin/specializations/${g.id}?tab=projects`} className="text-brand-600">{g.name}</Link> : <span className="text-muted">شخصي</span>}</td>
              <td className="tabular-nums">{members}</td><td className="text-xs">{fmtDate(p.updatedAt)}</td>
              <td><ActionForm action={reviewProject} className="flex flex-wrap gap-1" inlineMsg={false}><input type="hidden" name="id" value={p.id} />
                <select name="status" defaultValue={p.status} className="input !h-8 !w-auto text-xs" aria-label="الحالة">{Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <input name="note" className="input !h-8 !w-36 text-xs" placeholder="ملاحظة للعضو" aria-label="ملاحظة" />
                <Submit className="btn-outline btn-sm" pendingText="...">حفظ</Submit></ActionForm>
                <Badge tone={statusTone(p.status)} className="mt-1">{PROJECT_STATUS[p.status]}</Badge></td>
            </tr>))}
        </tbody></table></TableWrap>
      )}
    </div>
  );
}
