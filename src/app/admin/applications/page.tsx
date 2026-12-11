import Link from "next/link";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Empty, PageHeader, Pager, TableWrap } from "@/components/ui";
import { ageFrom, fmtDate } from "@/lib/utils";
import { GENDER } from "@/lib/labels";

export const metadata = { title: "طلبات العضوية" };
const PER = 25;

export default async function ApplicationsAdmin({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string; club?: string }> }) {
  const sp = await searchParams;
  const { access } = await requirePermission("applications.view");
  const scope = access.scope("applications.view");
  const page = Math.max(1, Number(sp.page ?? 1));
  const statuses = await db.select().from(schema.applicationStatuses).orderBy(asc(schema.applicationStatuses.sortOrder));
  const conds: SQL[] = [];
  if (!scope.all) {
    const ids = [...scope.clubIds];
    conds.push(ids.length ? or(inArray(schema.membershipApplications.requestedClubId, ids), inArray(schema.membershipApplications.targetClubId, ids))! : sql`false`);
  }
  if (sp.status) conds.push(eq(schema.membershipApplications.statusKey, sp.status));
  if (sp.q) conds.push(or(ilike(schema.users.fullName, `%${sp.q}%`), ilike(schema.users.email, `%${sp.q}%`), ilike(schema.users.phone, `%${sp.q}%`))!);
  const where = conds.length ? and(...conds) : undefined;
  const [rows, [{ c: total }], counts] = await Promise.all([
    db.select({ a: schema.membershipApplications, u: schema.users, p: schema.memberProfiles, s: schema.applicationStatuses, club: schema.clubs.name })
      .from(schema.membershipApplications).innerJoin(schema.users, eq(schema.users.id, schema.membershipApplications.userId))
      .leftJoin(schema.memberProfiles, eq(schema.memberProfiles.userId, schema.users.id))
      .innerJoin(schema.applicationStatuses, eq(schema.applicationStatuses.key, schema.membershipApplications.statusKey))
      .leftJoin(schema.clubs, eq(schema.clubs.id, schema.membershipApplications.requestedClubId))
      .where(where).orderBy(desc(schema.membershipApplications.createdAt)).limit(PER).offset((page - 1) * PER),
    db.select({ c: sql<number>`count(*)::int` }).from(schema.membershipApplications).innerJoin(schema.users, eq(schema.users.id, schema.membershipApplications.userId)).where(where),
    db.select({ k: schema.membershipApplications.statusKey, c: sql<number>`count(*)::int` }).from(schema.membershipApplications).groupBy(schema.membershipApplications.statusKey),
  ]);
  const diag = rows.length ? await db.select({ u: schema.diagnosticResults.userId }).from(schema.diagnosticResults).where(inArray(schema.diagnosticResults.userId, rows.map((r) => r.u.id))) : [];
  const hasDiag = new Set(diag.map((d) => d.u));
  const qs = (o: Record<string, string | undefined>) => "?" + new URLSearchParams(Object.entries({ ...sp, page: undefined, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader title="طلبات العضوية" subtitle="مراجعة الطلبات وتوجيه المشاركين إلى الجهة المناسبة" />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href={qs({ status: undefined })} className={`chip px-3 py-1.5 ${!sp.status ? "bg-navy-900 text-white" : "bg-surface border border-line"}`}>الكل</Link>
        {statuses.map((s) => <Link key={s.key} href={qs({ status: s.key })} className={`chip px-3 py-1.5 ${sp.status === s.key ? "bg-navy-900 text-white" : "bg-surface border border-line"}`}>
          <span className="size-2 rounded-full" style={{ background: s.color }} />{s.name}<span className="opacity-70">{counts.find((c) => c.k === s.key)?.c ?? 0}</span></Link>)}
      </div>
      <form className="mb-4 flex gap-2">{sp.status && <input type="hidden" name="status" value={sp.status} />}<input name="q" defaultValue={sp.q} className="input max-w-sm" placeholder="بحث بالاسم أو البريد أو الجوال" /><button className="btn-outline">بحث</button></form>
      {rows.length === 0 ? <Empty title="لا توجد طلبات" icon="ClipboardList" /> : (
        <TableWrap><table className="table"><thead><tr><th>المتقدم</th><th>العمر / الجنس</th><th>المدينة</th><th>الجهة المطلوبة</th><th>التشخيص</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>
          {rows.map(({ a, u, p, s, club }) => (
            <tr key={a.id}><td><Link href={`/admin/applications/${a.id}`} className="font-medium text-brand-600 hover:underline">{u.fullName}</Link><div className="text-xs text-muted" dir="ltr">{u.email}</div></td>
              <td>{ageFrom(p?.birthDate) ?? "—"} · {p?.gender ? GENDER[p.gender] : "—"}</td><td>{p?.city ?? "—"}</td><td>{club ?? <span className="text-muted">للتوجيه</span>}</td>
              <td>{hasDiag.has(u.id) ? <Badge tone="green">مكتمل</Badge> : <Badge tone="slate">لم يكتمل</Badge>}</td>
              <td><Badge color={s.color}>{s.name}</Badge></td><td className="text-xs text-muted">{fmtDate(a.createdAt)}</td></tr>))}
        </tbody></table></TableWrap>
      )}
      <Pager page={page} total={total} perPage={PER} base={qs({})} />
    </div>
  );
}
