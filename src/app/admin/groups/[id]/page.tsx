import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, PageHeader, Tabs, TableWrap } from "@/components/ui";
import { ActionForm, Submit, CheckAll } from "@/components/client";
import { GroupForm } from "@/components/admin/group-form";
import { groupMembersAction, deleteGroup } from "@/app/actions/admin/structure";
import { scopedLists } from "@/server/services/scope-lists";

export default async function GroupAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab = "members" } = await searchParams;
  const { access } = await requirePermission("groups.manage");
  if (!access.can("groups.manage", { groupId: id })) notFound();
  const [g] = await db.select().from(schema.groups).where(eq(schema.groups.id, id));
  if (!g) notFound();
  const scopes = await db.select().from(schema.groupScopes).where(eq(schema.groupScopes.groupId, id));
  const members = await db.select({ gm: schema.groupMembers, u: schema.users }).from(schema.groupMembers).innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId)).where(eq(schema.groupMembers.groupId, id));
  const specIds = scopes.filter((s) => s.scopeType === "specialization").map((s) => s.scopeId), clubIds = scopes.filter((s) => s.scopeType === "club").map((s) => s.scopeId);
  // المرشحون: أعضاء المجالات/الأندية المرتبطة غير المضافين
  const existing = members.map((m) => m.u.id);
  const candidates = await db.selectDistinct({ id: schema.users.id, name: schema.users.fullName }).from(schema.users)
    .where(and(sql`(${specIds.length ? sql`exists (select 1 from specialization_members sm where sm.user_id=${schema.users.id} and sm.status='active' and sm.specialization_id in ${specIds})` : sql`false`}
      or ${clubIds.length ? sql`exists (select 1 from memberships m where m.user_id=${schema.users.id} and m.status='active' and m.club_id in ${clubIds})` : sql`false`})`,
      existing.length ? notInArray(schema.users.id, existing) : undefined)).orderBy(asc(schema.users.fullName)).limit(500);
  const lists = tab === "settings" ? await scopedLists(access, "groups.manage") : null;
  const users = tab === "settings" ? await db.select({ id: schema.users.id, fullName: schema.users.fullName }).from(schema.users).orderBy(asc(schema.users.fullName)).limit(1000) : [];
  return (
    <div>
      <PageHeader back={{ href: "/admin/groups", label: "المجموعات" }} title={g.name} actions={<Link href={`/app/groups/${id}`} className="btn-outline">صفحة المجموعة</Link>} />
      <Tabs active={tab} tabs={[{ key: "members", label: "الأعضاء", href: "?tab=members", count: members.length }, { key: "settings", label: "الإعدادات", href: "?tab=settings" }]} />
      {tab === "members" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2"><TableWrap><table className="table"><thead><tr><th>العضو</th><th>الدور</th><th>الحالة</th><th></th></tr></thead><tbody>
            {members.map(({ gm, u }) => <tr key={u.id}><td className="flex items-center gap-2"><Avatar name={u.fullName} src={u.avatarUrl} size={28} />{u.fullName}</td><td>{gm.role === "leader" ? <Badge tone="amber">قائد</Badge> : "عضو"}</td><td><Badge tone={gm.status === "active" ? "green" : gm.status === "invited" ? "violet" : "slate"}>{gm.status === "active" ? "نشط" : gm.status === "invited" ? "مدعو" : "اعتذر"}</Badge></td>
              <td><ActionForm action={groupMembersAction} inlineMsg={false} confirm="إزالة العضو من المجموعة؟"><input type="hidden" name="groupId" value={id} /><input type="hidden" name="op" value="remove" /><input type="hidden" name="userId" value={u.id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">إزالة</Submit></ActionForm></td></tr>)}
          </tbody></table></TableWrap></div>
          <Card title="إضافة أو دعوة أعضاء">
            {candidates.length === 0 ? <p className="text-sm text-muted">لا يوجد مرشحون إضافيون من المجالات/الأندية المرتبطة.</p> : (
              <ActionForm action={groupMembersAction} className="space-y-3"><input type="hidden" name="groupId" value={id} />
                <CheckAll target="cand" />
                <div className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-line p-2">{candidates.map((c) => <label key={c.id} className="flex items-center gap-2 rounded-lg p-1.5 text-sm hover:bg-surface-2"><input type="checkbox" name="userIds" value={c.id} data-group="cand" className="accent-brand-600" />{c.name}</label>)}</div>
                <div className="flex gap-2"><Submit className="btn-primary flex-1" name="op" value="add">إضافة مباشرة</Submit><Submit className="btn-outline flex-1" name="op" value="invite">إرسال دعوة</Submit></div>
              </ActionForm>
            )}
          </Card>
        </div>
      )}
      {tab === "settings" && lists && (
        <div className="max-w-4xl space-y-6">
          <GroupForm group={g} specs={lists.specs} clubs={lists.clubs} selSpecs={specIds} selClubs={clubIds} users={users} />
          <Card title="منطقة الخطر"><ActionForm action={deleteGroup} confirm="حذف المجموعة؟"><input type="hidden" name="id" value={id} /><Submit className="btn-danger">حذف المجموعة</Submit></ActionForm></Card>
        </div>
      )}
    </div>
  );
}
