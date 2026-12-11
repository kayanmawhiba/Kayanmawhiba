import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { DynIcon, Empty, PageHeader, Tabs } from "@/components/ui";
import { groupCalendar, groupPlans } from "@/server/services/structure";
import { MonthCalendar } from "@/components/member/plan";
import { ProgressBar } from "@/components/member/kayan";
import { PLAN_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "الخطط والتقويم" };

export default async function PlansAdmin({ searchParams }: { searchParams: Promise<{ tab?: string; m?: string }> }) {
  const { tab = "plans", m } = await searchParams;
  const { access } = await requirePermission("plans.manage");
  const scope = access.scope("plans.manage");
  const specs = (await db.select({ s: schema.specializations, club: schema.clubs.name }).from(schema.specializations).innerJoin(schema.clubs, eq(schema.clubs.id, schema.specializations.clubId))
    .where(eq(schema.specializations.active, true)).orderBy(asc(schema.clubs.sortOrder), asc(schema.specializations.sortOrder)))
    .filter(({ s }) => scope.all || scope.specIds.has(s.id) || scope.clubIds.has(s.clubId));
  const data = await Promise.all(specs.map(async ({ s, club }) => ({ s, club, plans: await groupPlans(s.id, { includeHidden: true }) })));
  const calendar = tab !== "calendar" ? [] : (await Promise.all(specs.map(async ({ s }) => {
    const list = await groupCalendar(s.id, new Date(Date.now() - 400 * 86400_000));
    return list.map((e) => ({ ...e, title: `${s.name}: ${e.title}`, href: e.href?.startsWith("?") ? `/admin/specializations/${s.id}${e.href}` : e.href?.replace("/app/events/", "/admin/events/") }));
  }))).flat().sort((a, b) => a.date.localeCompare(b.date));
  const withPlan = data.filter((d) => d.plans.length).length;
  return (
    <div>
      <PageHeader title="الخطط والتقويم" subtitle={`خطط مجموعات الاهتمام وتقويمها الموحد · ${withPlan} من ${data.length} مجموعة لديها خطة`} />
      <Tabs active={tab} tabs={[{ key: "plans", label: "خطط المجموعات", href: "?tab=plans" }, { key: "calendar", label: "التقويم الموحد", href: "?tab=calendar" }]} />
      {tab === "plans" && (data.length === 0 ? <Empty title="لا توجد مجموعات اهتمام في نطاقك" icon="Shapes" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map(({ s, club, plans }) => (
            <article key={s.id} className="card flex flex-col p-5">
              <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-5" /></span>
                <div className="min-w-0 flex-1"><b className="block truncate">{s.name}</b><span className="text-xs text-muted">{club}</span></div></div>
              <div className="mt-4 flex-1 space-y-3">
                {plans.length === 0 ? <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">لا توجد خطة بعد</p> : plans.map((p) => (
                  <div key={p.plan.id}><div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate"><b>{p.plan.title}</b> <span className="text-xs text-muted">({PLAN_STATUS[p.plan.status]})</span></span><span className="tabular-nums">{p.progress}%</span></div>
                    <ProgressBar value={p.progress} color={s.color} label={p.plan.title} /><p className="mt-1 text-xs text-muted">{p.done}/{p.total} بنود · {p.plan.endDate ? `حتى ${fmtDate(p.plan.endDate)}` : "بلا تاريخ نهاية"}</p></div>))}
              </div>
              <Link href={`/admin/specializations/${s.id}?tab=plan`} className="btn-outline btn-sm mt-4">{plans.length ? "إدارة الخطة" : "إنشاء خطة"}</Link>
            </article>
          ))}
        </div>
      ))}
      {tab === "calendar" && <MonthCalendar entries={calendar} month={m} baseHref="?tab=calendar" />}
    </div>
  );
}
