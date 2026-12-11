import Link from "next/link";
import { Plus, Settings2 } from "lucide-react";
import { requireClub } from "../guard";
import { clubGroups, clubSpecStats } from "@/server/services/club-workspace";
import { Badge, Card, DynIcon, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "المجالات والمجموعات" };

export default async function ClubStructure({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access, club } = await requireClub(id);
  const [specs, groups] = await Promise.all([clubSpecStats(id), clubGroups(id)]);
  const canSpecs = access.can("specializations.manage", { clubId: id });
  const canGroups = access.can("groups.manage", { clubId: id });
  return (
    <div className="space-y-8">
      <PageHeader title="المجالات والمجموعات" subtitle={`البنية التخصصية لـ${club.name}: ${specs.length} مجال و${groups.length} مجموعة`}
        actions={canSpecs ? <Link href={`/admin/specializations/new?club=${id}`} className="btn-primary"><Plus className="size-4" />مجموعة اهتمام جديدة</Link> : undefined} />

      <section>
        <h2 className="mb-3 text-lg font-bold">مجموعات الاهتمام</h2>
        {specs.length === 0 ? <Empty title="لا توجد مجموعات اهتمام في هذا النادي" hint="أنشئ أول مجال لتوزيع الأعضاء حسب اهتماماتهم" icon="Shapes" /> : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {specs.map((s) => {
              const quiet = s.active && (s.members === 0 || (s.events30 === 0 && s.posts30 === 0));
              return (
                <div key={s.id} className="card overflow-hidden">
                  <div className="h-1.5" style={{ background: s.color ?? "#2563EB" }} />
                  <div className="p-4">
                    <div className="flex items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: s.color ?? "#2563EB" }}><DynIcon name={s.icon} className="size-5" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{s.name}</div>
                        <div className="text-xs text-muted">{s.supervisor ? `المشرف: ${s.supervisor}` : "لم يُسند مشرف بعد"}</div>
                      </div>
                      {!s.active ? <Badge tone="slate">موقوف</Badge> : quiet ? <Badge tone="amber">يحتاج متابعة</Badge> : <Badge tone="green">نشط</Badge>}
                    </div>
                    <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
                      {[["أعضاء", s.members], ["مجموعات", s.groups], ["فعاليات", s.events30], ["مشاركات", s.posts30]].map(([l, v]) => (
                        <div key={l as string} className="rounded-lg bg-surface-2 py-2"><dd className="text-lg font-bold tabular-nums">{v}</dd><dt className="text-[11px] text-muted">{l}</dt></div>
                      ))}
                    </dl>
                    <p className="mt-2 text-[11px] text-muted">الفعاليات والمشاركات خلال آخر 30 يوماً</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {s.pending > 0 && <Link href={`/club/${id}/requests?tab=specs`} className="btn-teal btn-sm">{s.pending} طلب انضمام</Link>}
                      <Link href={`/club/${id}/members?spec=${s.id}`} className="btn-outline btn-sm">الأعضاء</Link>
                      {canSpecs && <Link href={`/admin/specializations/${s.id}`} className="btn-ghost btn-sm"><Settings2 className="size-4" />إدارة</Link>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">المجموعات والفرق</h2>
          {canGroups && <Link href="/admin/groups/new" className="btn-outline btn-sm"><Plus className="size-4" />مجموعة جديدة</Link>}
        </div>
        {groups.length === 0 ? <Empty title="لا توجد مجموعات مرتبطة بالنادي" icon="UsersRound" /> : (
          <Card bodyClass="p-0">
            <ul className="divide-y divide-line">
              {groups.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center gap-3 p-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2"><DynIcon name="UsersRound" className="size-5 text-brand-600" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="font-medium">{g.name}</span>{!g.active && <Badge tone="slate">موقوفة</Badge>}</div>
                    <div className="text-xs text-muted">{g.leader ? `القائد: ${g.leader}` : "بلا قائد"} · {g.scopes}</div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <Badge tone="blue">{g.members} عضو</Badge>
                    {g.invited > 0 && <Badge tone="amber">{g.invited} دعوة معلّقة</Badge>}
                    <Badge tone={g.posts30 ? "green" : "slate"}>{g.posts30} نقاش/30 يوماً</Badge>
                  </div>
                  {canGroups && <Link href={`/admin/groups/${g.id}`} className="btn-ghost btn-sm"><Settings2 className="size-4" />إدارة</Link>}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>
    </div>
  );
}
