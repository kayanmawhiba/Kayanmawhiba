import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, DynIcon, Empty, PageHeader, Tabs, TableWrap, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { ClubForm } from "@/components/admin/club-form";
import { setMembership, deleteClub } from "@/app/actions/admin/structure";
import { staffCandidates } from "@/server/services/staff-users";
import { ageFrom, fmtDate } from "@/lib/utils";
import { GENDER, MEMBERSHIP_STATUS } from "@/lib/labels";

export default async function ClubAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; st?: string }> }) {
  const { id } = await params; const { tab = "members", st } = await searchParams;
  const { access } = await requirePermission("clubs.members");
  if (!access.can("clubs.members", { clubId: id })) notFound();
  const [club] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, id));
  if (!club) notFound();
  const canEdit = access.can("clubs.manage", { clubId: id });
  const [settings] = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.clubId, id));
  const members = await db.select({ m: schema.memberships, u: schema.users, p: schema.memberProfiles }).from(schema.memberships).innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId)).leftJoin(schema.memberProfiles, eq(schema.memberProfiles.userId, schema.users.id))
    .where(and(eq(schema.memberships.clubId, id), st ? eq(schema.memberships.status, st) : undefined)).orderBy(desc(schema.memberships.joinedAt)).limit(300);
  const counts = await db.select({ s: schema.memberships.status, c: sql<number>`count(*)::int` }).from(schema.memberships).where(eq(schema.memberships.clubId, id)).groupBy(schema.memberships.status);
  const specs = await db.select().from(schema.specializations).where(eq(schema.specializations.clubId, id)).orderBy(asc(schema.specializations.sortOrder));
  const staff = await db.select({ name: schema.users.fullName, role: schema.roles.name, uid: schema.users.id }).from(schema.userRoles).innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId)).innerJoin(schema.users, eq(schema.users.id, schema.userRoles.userId)).where(and(eq(schema.userRoles.scopeType, "club"), eq(schema.userRoles.scopeId, id)));
  const editData = tab === "settings" && canEdit ? await Promise.all([db.select().from(schema.interests).orderBy(asc(schema.interests.sortOrder)), db.select().from(schema.clubInterests).where(eq(schema.clubInterests.clubId, id)), staffCandidates(), db.select().from(schema.ageGroups).where(eq(schema.ageGroups.active, true))]) : null;
  const cnt = (s: string) => counts.find((c) => c.s === s)?.c ?? 0;
  return (
    <div>
      <PageHeader back={{ href: "/admin/clubs", label: "الأندية" }} title={club.name} subtitle={club.description?.slice(0, 140)} actions={<div className="flex gap-2"><Link href={`/club/${id}`} className="btn-primary">مساحة مدير النادي</Link><Link href={`/app/communities/${id}`} className="btn-outline">صفحة المجتمع</Link></div>} />
      <Tabs active={tab} tabs={[{ key: "members", label: "الأعضاء", href: "?tab=members", count: counts.reduce((s, c) => s + c.c, 0) }, { key: "specs", label: "المجالات", href: "?tab=specs", count: specs.length }, { key: "staff", label: "الفريق الإداري", href: "?tab=staff", count: staff.length }, ...(canEdit ? [{ key: "settings", label: "الإعدادات", href: "?tab=settings" }] : [])]} />
      {tab === "members" && (
        <div className="grid gap-6 lg:grid-cols-4">
          <div className="lg:col-span-3">
            <div className="mb-3 flex flex-wrap gap-2">{[["", "الكل"], ...Object.entries(MEMBERSHIP_STATUS)].map(([k, v]) => <Link key={k} href={`?tab=members${k ? `&st=${k}` : ""}`} className={`chip px-3 py-1 ${(st ?? "") === k ? "bg-navy-900 text-white" : "bg-surface border border-line"}`}>{v}{k && ` (${cnt(k)})`}</Link>)}</div>
            {members.length === 0 ? <Empty title="لا يوجد أعضاء" icon="Users" /> : (
              <TableWrap><table className="table"><thead><tr><th>العضو</th><th>العمر/الجنس</th><th>منذ</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>
                {members.map(({ m, u, p }) => <tr key={m.id}><td><Link href={`/admin/members/${u.id}`} className="flex items-center gap-2 font-medium text-brand-600"><Avatar name={u.fullName} src={u.avatarUrl} size={28} />{u.fullName}</Link>{m.notes && <div className="text-xs text-muted">{m.notes}</div>}</td>
                  <td className="text-xs">{ageFrom(p?.birthDate) ?? "—"} · {p?.gender ? GENDER[p.gender] : "—"}</td><td className="text-xs">{fmtDate(m.joinedAt)}</td><td><Badge tone={statusTone(m.status)}>{MEMBERSHIP_STATUS[m.status]}</Badge></td>
                  <td><div className="flex gap-1">
                    {m.status !== "active" && <ActionForm action={setMembership} inlineMsg={false}><input type="hidden" name="clubId" value={id} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="active" /><Submit className="btn-teal btn-sm" pendingText="...">قبول</Submit></ActionForm>}
                    {m.status === "active" && <ActionForm action={setMembership} inlineMsg={false} confirm="تعليق عضوية هذا العضو؟"><input type="hidden" name="clubId" value={id} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="suspended" /><Submit className="btn-outline btn-sm" pendingText="...">تعليق</Submit></ActionForm>}
                    {m.status !== "ended" && <ActionForm action={setMembership} inlineMsg={false} confirm="إنهاء العضوية؟"><input type="hidden" name="clubId" value={id} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="ended" /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">إنهاء</Submit></ActionForm>}
                  </div></td></tr>)}
              </tbody></table></TableWrap>
            )}
          </div>
          <Card title="إضافة عضو">
            <ActionForm action={setMembership} resetOnSuccess className="space-y-2"><input type="hidden" name="clubId" value={id} /><input type="hidden" name="status" value="active" />
              <input name="email" type="email" required dir="ltr" className="input" placeholder="بريد العضو" /><input name="notes" className="input" placeholder="ملاحظة (اختياري)" /><Submit className="btn-primary w-full">إضافة</Submit></ActionForm>
          </Card>
        </div>
      )}
      {tab === "specs" && (
        <div><div className="mb-4 flex justify-end">{access.can("specializations.manage", { clubId: id }) && <Link href={`/admin/specializations/new?club=${id}`} className="btn-primary">مجموعة اهتمام جديدة</Link>}</div>
          {specs.length === 0 ? <Empty title="لا توجد مجموعات اهتمام" icon="Shapes" /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{specs.map((s) => <Link key={s.id} href={`/admin/specializations/${s.id}`} className="card card-hover flex items-center gap-3 p-4"><span className="grid size-11 place-items-center rounded-xl text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-5" /></span><span className="flex-1 font-semibold">{s.name}</span>{!s.active && <Badge tone="red">موقوف</Badge>}</Link>)}</div>}</div>
      )}
      {tab === "staff" && <Card>{staff.length === 0 ? <p className="text-sm text-muted">لم يُسند أي دور على هذا النادي بعد. يمكنك إسناد الأدوار من صفحة العضو ← الأدوار.</p> : <ul className="divide-y divide-line">{staff.map((s, i) => <li key={i} className="flex justify-between py-2 text-sm"><Link href={`/admin/members/${s.uid}?tab=roles`} className="text-brand-600">{s.name}</Link><Badge tone="blue">{s.role}</Badge></li>)}</ul>}</Card>}
      {tab === "settings" && editData && (
        <div className="max-w-4xl space-y-6">
          <ClubForm club={club} settings={settings} interests={editData[0]} selected={editData[1].map((x) => x.interestId)} users={editData[2]} ageGroups={editData[3]} />
          {access.isPlatform("clubs.manage") && <Card title="منطقة الخطر"><ActionForm action={deleteClub} confirm="حذف النادي نهائياً؟"><input type="hidden" name="id" value={id} /><p className="mb-3 text-sm text-muted">لا يمكن حذف نادٍ له أعضاء، ويمكن إيقافه بدلاً من ذلك.</p><Submit className="btn-danger">حذف النادي</Submit></ActionForm></Card>}
        </div>
      )}
    </div>
  );
}
