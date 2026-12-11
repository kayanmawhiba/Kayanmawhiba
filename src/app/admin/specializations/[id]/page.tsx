import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, Empty, PageHeader, Tabs, TableWrap, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { SpecForm } from "@/components/admin/spec-form";
import { setSpecMember, deleteSpecialization } from "@/app/actions/admin/structure";
import { staffCandidates } from "@/server/services/staff-users";
import { fmtDate } from "@/lib/utils";

const ST: Record<string, string> = { active: "عضو", pending: "بانتظار الموافقة", ended: "منسحب" };
export default async function SpecAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab = "members" } = await searchParams;
  const { access } = await requirePermission("specializations.manage");
  const [spec] = await db.select().from(schema.specializations).where(eq(schema.specializations.id, id));
  if (!spec || !access.can("specializations.manage", { specializationId: id, clubId: spec.clubId })) notFound();
  const members = await db.select({ m: schema.specializationMembers, u: schema.users }).from(schema.specializationMembers).innerJoin(schema.users, eq(schema.users.id, schema.specializationMembers.userId)).where(eq(schema.specializationMembers.specializationId, id)).orderBy(asc(schema.specializationMembers.status));
  const gIds = (await db.select({ id: schema.groupScopes.groupId }).from(schema.groupScopes).where(and(eq(schema.groupScopes.scopeType, "specialization"), eq(schema.groupScopes.scopeId, id)))).map((x) => x.id);
  const groups = gIds.length ? await db.select().from(schema.groups).where(inArray(schema.groups.id, gIds)) : [];
  const editData = tab === "settings" ? await Promise.all([db.select().from(schema.clubs).orderBy(asc(schema.clubs.sortOrder)), db.select().from(schema.interests).orderBy(asc(schema.interests.sortOrder)), db.select().from(schema.specializationInterests).where(eq(schema.specializationInterests.specializationId, id)), staffCandidates()]) : null;
  return (
    <div>
      <PageHeader back={{ href: "/admin/specializations", label: "المجالات" }} title={spec.name} actions={<><Link href={`/admin/groups/new?spec=${id}`} className="btn-outline">مجموعة جديدة</Link><Link href={`/app/specializations/${id}`} className="btn-outline">صفحة المجال</Link></>} />
      <Tabs active={tab} tabs={[{ key: "members", label: "الأعضاء", href: "?tab=members", count: members.length }, { key: "groups", label: "المجموعات", href: "?tab=groups", count: groups.length }, { key: "settings", label: "الإعدادات", href: "?tab=settings" }]} />
      {tab === "members" && (
        <div className="grid gap-6 lg:grid-cols-4">
          <div className="lg:col-span-3">{members.length === 0 ? <Empty title="لا يوجد أعضاء" icon="Users" /> : (
            <TableWrap><table className="table"><thead><tr><th>العضو</th><th>منذ</th><th>الحالة</th><th></th></tr></thead><tbody>
              {members.map(({ m, u }) => <tr key={m.id}><td><Link href={`/admin/members/${u.id}`} className="flex items-center gap-2 text-brand-600"><Avatar name={u.fullName} src={u.avatarUrl} size={28} />{u.fullName}</Link></td><td className="text-xs">{fmtDate(m.joinedAt)}</td><td><Badge tone={statusTone(m.status)}>{ST[m.status]}</Badge></td>
                <td><div className="flex gap-1">{m.status !== "active" && <ActionForm action={setSpecMember} inlineMsg><input type="hidden" name="specializationId" value={id} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="active" /><Submit className="btn-teal btn-sm" pendingText="...">قبول</Submit></ActionForm>}
                  {m.status !== "ended" && <ActionForm action={setSpecMember} inlineMsg={false} confirm="إنهاء عضوية المجال؟"><input type="hidden" name="specializationId" value={id} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="ended" /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">إزالة</Submit></ActionForm>}</div></td></tr>)}
            </tbody></table></TableWrap>)}</div>
          <Card title="إسناد عضو"><ActionForm action={setSpecMember} resetOnSuccess className="space-y-2"><input type="hidden" name="specializationId" value={id} /><input type="hidden" name="status" value="active" /><input name="email" type="email" required dir="ltr" className="input" placeholder="بريد العضو" /><Submit className="btn-primary w-full">إسناد</Submit></ActionForm><p className="mt-2 text-xs text-muted">يجب أن يكون العضو منتمياً للنادي.</p></Card>
        </div>
      )}
      {tab === "groups" && (groups.length === 0 ? <Empty title="لا توجد مجموعات" icon="UsersRound" action={<Link href={`/admin/groups/new?spec=${id}`} className="btn-primary">إنشاء مجموعة</Link>} /> :
        <div className="grid gap-4 md:grid-cols-3">{groups.map((g) => <Link key={g.id} href={`/admin/groups/${g.id}`} className="card card-hover p-4"><div className="font-semibold">{g.name}</div><p className="mt-1 text-sm text-muted line-clamp-2">{g.description}</p></Link>)}</div>)}
      {tab === "settings" && editData && (
        <div className="max-w-4xl space-y-6">
          <SpecForm spec={spec} clubs={editData[0].filter((c) => access.can("specializations.manage", { clubId: c.id }) || c.id === spec.clubId)} interests={editData[1]} selected={editData[2].map((x) => x.interestId)} users={editData[3]} />
          <Card title="منطقة الخطر"><ActionForm action={deleteSpecialization} confirm="حذف المجال وكل عضوياته؟ يُفضّل إيقافه بدلاً من الحذف."><input type="hidden" name="id" value={id} /><Submit className="btn-danger">حذف المجال</Submit></ActionForm></Card>
        </div>
      )}
    </div>
  );
}
