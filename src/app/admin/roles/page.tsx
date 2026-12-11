import { asc, eq, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { PERMISSIONS, type Permission } from "@/server/permissions";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { saveRole, deleteRole } from "@/app/actions/admin/people";
import { SCOPE } from "@/lib/labels";

export const metadata = { title: "الأدوار والصلاحيات" };
const GROUPS = [...new Set(Object.values(PERMISSIONS).map((p) => p.group))];

export default async function RolesAdmin() {
  await requirePermission("roles.manage");
  const [roles, rp] = await Promise.all([
    db.select({ r: schema.roles, holders: sql<number>`(select count(*)::int from user_roles ur where ur.role_id = ${schema.roles.id})` }).from(schema.roles).orderBy(asc(schema.roles.createdAt)),
    db.select().from(schema.rolePermissions),
  ]);
  const permsOf = (id: string) => new Set(rp.filter((x) => x.roleId === id).map((x) => x.permissionKey));
  const form = (r?: (typeof roles)[number]["r"]) => {
    const has = r ? permsOf(r.id) : new Set<string>();
    const locked = r?.key === "system_admin";
    return (
      <ActionForm action={saveRole} resetOnSuccess={!r} className="space-y-4">
        {r && <input type="hidden" name="id" value={r.id} />}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="اسم الدور"><input name="name" required defaultValue={r?.name} disabled={locked} className="input" /></Field>
          {!r && <Field label="المفتاح (لاتيني)"><input name="key" dir="ltr" className="input" placeholder="e.g. content_editor" /></Field>}
          <Field label="النطاق الطبيعي"><select name="defaultScope" defaultValue={r?.defaultScope ?? "platform"} disabled={locked} className="input">{Object.entries(SCOPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="الوصف" className={r ? "sm:col-span-1" : "sm:col-span-3"}><input name="description" defaultValue={r?.description ?? ""} disabled={locked} className="input" /></Field>
        </div>
        {locked ? <p className="text-sm text-muted">مدير النظام يملك جميع الصلاحيات دائماً ولا يمكن تقييده.</p> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {GROUPS.map((g) => <fieldset key={g} className="rounded-xl border border-line p-3"><legend className="px-1 text-xs font-semibold text-muted">{g}</legend>
              {(Object.entries(PERMISSIONS) as [Permission, { name: string; group: string }][]).filter(([, p]) => p.group === g).map(([k, p]) =>
                <label key={k} className="flex items-start gap-2 py-1 text-sm"><input type="checkbox" name="perms" value={k} defaultChecked={has.has(k)} className="mt-0.5 accent-brand-600" />{p.name}</label>)}
            </fieldset>)}
          </div>)}
        {!locked && <Submit>{r ? "حفظ الصلاحيات" : "إنشاء الدور"}</Submit>}
      </ActionForm>);
  };
  return (
    <div>
      <PageHeader title="الأدوار والصلاحيات" subtitle="صلاحيات الدور تُطبّق ضمن النطاق الذي يُسند عليه (المنصة، نادٍ، مجال، مجموعة، فعالية)" />
      <div className="space-y-3">
        {roles.map(({ r, holders }) => (
          <details key={r.id} className="card group p-4">
            <summary className="flex cursor-pointer list-none items-center gap-2">
              <span className="font-semibold">{r.name}</span><code className="text-xs text-muted">{r.key}</code>
              {r.isSystem && <Badge tone="blue">أساسي</Badge>}<Badge>{SCOPE[r.defaultScope]}</Badge>
              <span className="ms-auto text-xs text-muted">{r.key === "system_admin" ? "كل الصلاحيات" : `${permsOf(r.id).size} صلاحية`} · {holders} مستخدم</span>
            </summary>
            <div className="mt-4 border-t border-line pt-4">{form(r)}
              {!r.isSystem && <ActionForm action={deleteRole} confirm="حذف الدور؟ سيُسحب من جميع حامليه." className="mt-3"><input type="hidden" name="id" value={r.id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">حذف الدور</Submit></ActionForm>}
            </div>
          </details>))}
        <Card title="دور جديد">{form()}</Card>
      </div>
    </div>
  );
}
