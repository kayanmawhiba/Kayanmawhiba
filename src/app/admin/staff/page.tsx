import Link from "next/link";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { scopedLists, scopeName } from "@/server/services/scope-lists";
import { Avatar, Badge, Card, Empty, Field, PageHeader, TableWrap } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { createStaffUser } from "@/app/actions/admin/people";

export const metadata = { title: "المشرفون والمدربون" };

export default async function StaffAdmin() {
  const { access } = await requirePermission("staff.manage");
  const lists = await scopedLists(access, "staff.manage");
  const [clubs, specs, groups] = await Promise.all([db.select({ id: schema.clubs.id, name: schema.clubs.name }).from(schema.clubs), db.select({ id: schema.specializations.id, name: schema.specializations.name }).from(schema.specializations), db.select({ id: schema.groups.id, name: schema.groups.name }).from(schema.groups)]);
  const full = { clubs, specs, groups };
  const rows = await db.select({ ur: schema.userRoles, role: schema.roles, u: schema.users }).from(schema.userRoles)
    .innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId)).innerJoin(schema.users, eq(schema.users.id, schema.userRoles.userId))
    .where(sql`${schema.roles.key} not in ('member','guardian') and ${schema.users.status} <> 'deleted'`).orderBy(asc(schema.users.fullName));
  const visible = lists.all ? rows : rows.filter(({ ur }) => ur.scopeId && [...lists.clubs, ...lists.specs, ...lists.groups].some((x) => x.id === ur.scopeId));
  const byUser = new Map<string, { u: (typeof rows)[number]["u"]; roles: { name: string; scope: string }[] }>();
  for (const r of visible) {
    const e = byUser.get(r.u.id) ?? { u: r.u, roles: [] };
    e.roles.push({ name: r.role.name, scope: r.ur.scopeType === "event" ? "فعالية" : scopeName(full, r.ur.scopeType, r.ur.scopeId) });
    byUser.set(r.u.id, e);
  }
  const eventIds = visible.filter((r) => r.ur.scopeType === "event" && r.ur.scopeId).map((r) => r.ur.scopeId!);
  const evNames = eventIds.length ? new Map((await db.select({ id: schema.events.id, title: schema.events.title }).from(schema.events).where(inArray(schema.events.id, eventIds))).map((e) => [e.id, e.title])) : new Map();
  for (const r of visible) if (r.ur.scopeType === "event") { const e = byUser.get(r.u.id)!; const x = e.roles.find((y) => y.name === r.role.name && y.scope === "فعالية"); if (x) x.scope = `فعالية: ${evNames.get(r.ur.scopeId!) ?? ""}`; }
  return (
    <div>
      <PageHeader title="المشرفون والمدربون" subtitle="الحسابات ذات الأدوار الإشرافية ونطاق كل دور. لإسناد دور لعضو موجود افتح صفحته من «الأعضاء» ← تبويب الأدوار." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={`الفريق (${byUser.size})`} className="lg:col-span-2" bodyClass="p-0">
          {byUser.size === 0 ? <div className="p-5"><Empty title="لا يوجد مشرفون في نطاقك" icon="UserCog" /></div> : (
            <TableWrap><table className="table"><thead><tr><th>الاسم</th><th>الأدوار والنطاق</th><th></th></tr></thead><tbody>
              {[...byUser.values()].map(({ u, roles }) => <tr key={u.id}>
                <td><div className="flex items-center gap-2"><Avatar name={u.fullName} src={u.avatarUrl} size={32} /><div><div className="font-medium">{u.fullName}</div><div className="text-xs text-muted" dir="ltr">{u.email}</div></div></div></td>
                <td><div className="flex flex-wrap gap-1">{roles.map((r, i) => <Badge key={i} tone="blue">{r.name} — {r.scope}</Badge>)}</div></td>
                <td><Link href={`/admin/members/${u.id}?tab=roles`} className="btn-outline btn-sm">إدارة الأدوار</Link></td>
              </tr>)}
            </tbody></table></TableWrap>)}
        </Card>
        {access.isPlatform("staff.manage") && <Card title="حساب جديد لمشرف أو مدرب">
          <ActionForm action={createStaffUser} resetOnSuccess className="space-y-3">
            <Field label="الاسم الكامل"><input name="fullName" required className="input" /></Field>
            <Field label="البريد الإلكتروني"><input type="email" name="email" required dir="ltr" className="input" /></Field>
            <Field label="الجوال"><input name="phone" dir="ltr" className="input" /></Field>
            <Field label="كلمة مرور مؤقتة" hint="8 أحرف على الأقل، تتضمن حروفاً وأرقاماً"><input type="password" name="password" required minLength={8} className="input" autoComplete="new-password" /></Field>
            <Submit>إنشاء الحساب</Submit>
          </ActionForm>
        </Card>}
      </div>
    </div>
  );
}
