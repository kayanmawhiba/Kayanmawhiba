import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { Plus } from "lucide-react";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { audienceLabel } from "@/server/services/eligibility";
import { TIER, ADMISSION } from "@/lib/labels";

export const metadata = { title: "المجتمعات" };
export default async function ClubsAdmin() {
  const { access } = await requirePermission("clubs.members");
  const scope = access.scope("clubs.members");
  const all = await db.select().from(schema.clubs).orderBy(asc(schema.clubs.sortOrder));
  const clubs = (scope.all ? all : all.filter((c) => scope.clubIds.has(c.id))).sort((a, b) => Number(!a.tier) - Number(!b.tier) || Number(!a.active) - Number(!b.active));
  const stats = await db.execute<{ id: string; members: number; pending: number; specs: number }>(sql`select c.id,
    (select count(*) from memberships m where m.club_id=c.id and m.status='active')::int members,
    (select count(*) from memberships m where m.club_id=c.id and m.status='pending')::int pending,
    (select count(*) from specializations s where s.club_id=c.id)::int specs from clubs c`);
  const st = (id: string) => stats.rows.find((r) => r.id === id);
  return (
    <div>
      <PageHeader title="المجتمعات" subtitle="نادي كيان موهبة يضم مجتمع الموهوبين ومجتمع الواعدين، ويمكن إضافة مجتمعات أخرى بجمهورها وسياساتها" actions={access.isPlatform("clubs.manage") && <Link href="/admin/clubs/new" className="btn-primary"><Plus className="size-4" />مجتمع جديد</Link>} />
      {clubs.length === 0 ? <Empty title="لا توجد مجتمعات" icon="Building" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{clubs.map((c) => (
          <Link key={c.id} href={`/admin/clubs/${c.id}`} className="card card-hover overflow-hidden">
            <div className="h-1.5" style={{ background: c.color }} />
            <div className="p-5">
              <div className="flex items-center justify-between"><div className="flex gap-1.5"><Badge color={c.color}>{c.tier ? TIER[c.tier] : "مجتمع إضافي"}</Badge>{!c.active && <Badge tone="red">غير نشط</Badge>}{!c.registrationOpen && <Badge tone="slate">التسجيل مغلق</Badge>}</div>{(st(c.id)?.pending ?? 0) > 0 && <Badge tone="amber">{st(c.id)?.pending} طلب</Badge>}</div>
              <h3 className="mt-3 text-lg font-bold">{c.name}</h3>
              <div className="mt-2 text-xs text-muted">{audienceLabel({ gender: c.targetGender, minAge: c.minAge, maxAge: c.maxAge })} · {ADMISSION[c.admissionMethod]}</div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-surface-2 p-2"><div className="text-lg font-bold">{st(c.id)?.members ?? 0}{c.capacity ? <span className="text-xs text-muted">/{c.capacity}</span> : null}</div><div className="text-[11px] text-muted">عضو</div></div>
                <div className="rounded-xl bg-surface-2 p-2"><div className="text-lg font-bold">{st(c.id)?.specs ?? 0}</div><div className="text-[11px] text-muted">مجموعة اهتمام</div></div>
              </div>
            </div>
          </Link>))}</div>
      )}
    </div>
  );
}
