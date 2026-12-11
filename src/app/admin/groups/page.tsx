import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { Plus } from "lucide-react";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Empty, PageHeader, TableWrap } from "@/components/ui";

export const metadata = { title: "المجموعات والفرق" };
export default async function GroupsAdmin() {
  const { access } = await requirePermission("groups.manage");
  const scope = access.scope("groups.manage");
  const rows = await db.select({ g: schema.groups, leader: schema.users.fullName,
    members: sql<number>`(select count(*) from group_members m where m.group_id=${schema.groups.id} and m.status='active')::int`,
    invited: sql<number>`(select count(*) from group_members m where m.group_id=${schema.groups.id} and m.status='invited')::int`,
    scopes: sql<string>`(select string_agg(coalesce(s.name, c.name), '، ') from group_scopes gs left join specializations s on gs.scope_type='specialization' and s.id=gs.scope_id left join clubs c on gs.scope_type='club' and c.id=gs.scope_id where gs.group_id=${schema.groups.id})`,
    nScopes: sql<number>`(select count(*) from group_scopes gs where gs.group_id=${schema.groups.id})::int` })
    .from(schema.groups).leftJoin(schema.users, eq(schema.users.id, schema.groups.leaderUserId)).orderBy(desc(schema.groups.createdAt));
  const visible = rows.filter((r) => scope.all || scope.groupIds.has(r.g.id));
  return (
    <div>
      <PageHeader title="المجموعات والفرق" actions={<Link href="/admin/groups/new" className="btn-primary"><Plus className="size-4" />مجموعة جديدة</Link>} />
      {visible.length === 0 ? <Empty title="لا توجد مجموعات" icon="UsersRound" /> : (
        <TableWrap><table className="table"><thead><tr><th>المجموعة</th><th>التبعية</th><th>القائد</th><th>الأعضاء</th><th>الحالة</th></tr></thead><tbody>
          {visible.map(({ g, leader, members, invited, scopes, nScopes }) => <tr key={g.id}><td><Link href={`/admin/groups/${g.id}`} className="font-medium text-brand-600">{g.name}</Link></td><td className="text-xs">{scopes}{nScopes > 1 && <Badge tone="violet" className="ms-1">مشتركة</Badge>}</td><td>{leader ?? "—"}</td><td>{members}{invited > 0 && <span className="text-xs text-muted"> (+{invited} مدعو)</span>}</td><td>{g.active ? <Badge tone="green">نشطة</Badge> : <Badge tone="slate">موقوفة</Badge>}</td></tr>)}
        </tbody></table></TableWrap>
      )}
    </div>
  );
}
