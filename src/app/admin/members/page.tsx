import Link from "next/link";
import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { Download } from "lucide-react";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { scopedLists } from "@/server/services/scope-lists";
import { Avatar, Badge, Empty, PageHeader, Pager, TableWrap, statusTone } from "@/components/ui";
import { ageFrom, fmtDate } from "@/lib/utils";
import { CLASSIFICATION, GENDER, USER_STATUS } from "@/lib/labels";

export const metadata = { title: "الأعضاء" };
const PER = 30;

export default async function MembersAdmin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { access } = await requirePermission("members.view");
  const scope = access.scope("members.view");
  const lists = await scopedLists(access, "members.view");
  const page = Math.max(1, Number(sp.page ?? 1));
  const conds: SQL[] = [sql`${schema.users.status} <> 'deleted'`];
  const clubIds = sp.club ? [sp.club].filter((c) => scope.all || scope.clubIds.has(c)) : scope.all ? null : [...scope.clubIds];
  if (clubIds) conds.push(clubIds.length ? sql`exists (select 1 from memberships m where m.user_id = ${schema.users.id} and m.club_id in ${clubIds})` : sql`false`);
  if (sp.spec) conds.push(sql`exists (select 1 from specialization_members s where s.user_id = ${schema.users.id} and s.specialization_id = ${sp.spec})`);
  if (sp.cls) conds.push(sp.cls === "none" ? sql`${schema.memberProfiles.classification} is null` : eq(schema.memberProfiles.classification, sp.cls));
  if (sp.status) conds.push(eq(schema.users.status, sp.status as "active"));
  if (sp.gender) conds.push(eq(schema.memberProfiles.gender, sp.gender as "male"));
  if (sp.q) conds.push(or(ilike(schema.users.fullName, `%${sp.q}%`), ilike(schema.users.email, `%${sp.q}%`), ilike(schema.users.phone, `%${sp.q}%`), ilike(schema.memberProfiles.city, `%${sp.q}%`))!);
  const where = and(...conds);
  const [rows, [{ c: total }]] = await Promise.all([
    db.select({ u: schema.users, p: schema.memberProfiles }).from(schema.users).leftJoin(schema.memberProfiles, eq(schema.memberProfiles.userId, schema.users.id)).where(where).orderBy(desc(schema.users.createdAt)).limit(PER).offset((page - 1) * PER),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.users).leftJoin(schema.memberProfiles, eq(schema.memberProfiles.userId, schema.users.id)).where(where),
  ]);
  const mems = rows.length ? await db.select({ userId: schema.memberships.userId, name: schema.clubs.name, color: schema.clubs.color }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId)).where(and(inArray(schema.memberships.userId, rows.map((r) => r.u.id)), eq(schema.memberships.status, "active"))) : [];
  const qs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
  return (
    <div>
      <PageHeader title="إدارة الأعضاء" subtitle={`${total} عضو`} actions={access.any("reports.view") && <a href={`/api/v1/reports/members?${qs}`} className="btn-outline"><Download className="size-4" />تصدير CSV</a>} />
      <form className="card mb-4 flex flex-wrap items-end gap-3 p-4">
        <input name="q" defaultValue={sp.q} className="input min-w-52 flex-1" placeholder="بحث بالاسم أو البريد أو الجوال أو المدينة" />
        <select name="club" defaultValue={sp.club ?? ""} className="input w-auto"><option value="">كل المجتمعات</option>{lists.clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select name="spec" defaultValue={sp.spec ?? ""} className="input w-auto"><option value="">كل مجموعات الاهتمام</option>{lists.specs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select name="cls" defaultValue={sp.cls ?? ""} className="input w-auto" aria-label="نوع العضوية"><option value="">نوع العضوية</option><option value="gifted">موهوب</option><option value="promising">واعد بالموهبة</option><option value="none">غير مصنف</option></select>
        <select name="gender" defaultValue={sp.gender ?? ""} className="input w-auto"><option value="">الجنس</option><option value="male">ذكر</option><option value="female">أنثى</option></select>
        <select name="status" defaultValue={sp.status ?? ""} className="input w-auto"><option value="">الحالة</option><option value="active">نشط</option><option value="suspended">معلّق</option></select>
        <button className="btn-primary">تصفية</button>
      </form>
      {rows.length === 0 ? <Empty title="لا يوجد أعضاء مطابقون" icon="Users" /> : (
        <TableWrap><table className="table"><thead><tr><th>العضو</th><th>العمر</th><th>الجنس</th><th>المدينة</th><th>النوع</th><th>المجتمعات</th><th>الحالة</th><th>التسجيل</th></tr></thead><tbody>
          {rows.map(({ u, p }) => (
            <tr key={u.id}><td><Link href={`/admin/members/${u.id}`} className="flex items-center gap-2"><Avatar name={u.fullName} src={u.avatarUrl} size={32} /><span><span className="font-medium text-brand-600">{u.fullName}</span><span className="block text-xs text-muted" dir="ltr">{u.email}</span></span></Link></td>
              <td>{ageFrom(p?.birthDate) ?? "—"}</td><td>{p?.gender ? GENDER[p.gender] : "—"}</td><td>{p?.city ?? "—"}</td><td>{p?.classification ? <Badge tone={p.classification === "gifted" ? "teal" : "violet"}>{CLASSIFICATION[p.classification]}</Badge> : <span className="text-xs text-muted">—</span>}</td>
              <td><div className="flex flex-wrap gap-1">{mems.filter((m) => m.userId === u.id).map((m) => <Badge key={m.name} color={m.color}>{m.name}</Badge>)}</div></td>
              <td><Badge tone={statusTone(u.status)}>{USER_STATUS[u.status]}</Badge></td><td className="text-xs text-muted">{fmtDate(u.createdAt)}</td></tr>))}
        </tbody></table></TableWrap>
      )}
      <Pager page={page} total={total} perPage={PER} base={`?${qs}`} />
    </div>
  );
}
