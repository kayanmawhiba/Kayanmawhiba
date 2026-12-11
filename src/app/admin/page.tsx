import { requirePermission } from "@/server/rbac";
import { dashboardData, parseFilters, allowedClubs } from "@/server/services/analytics";
import { scopedLists } from "@/server/services/scope-lists";
import { Card, PageHeader, Stat, Badge } from "@/components/ui";
import { FilterBar } from "@/components/admin-filters";
import { TrendChart, BarsChart } from "@/components/charts";
import { CLUB_KIND } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "لوحة المؤشرات" };

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { access, user } = await requirePermission("dashboard.view");
  const clubs = allowedClubs(access);
  const lists = await scopedLists(access, "dashboard.view");
  // لا يُسمح بالتصفية على نادٍ خارج النطاق
  if (sp.club && clubs && !clubs.includes(sp.club)) sp.club = undefined;
  if (sp.spec && !lists.specs.some((s) => s.id === sp.spec)) sp.spec = undefined;
  const f = parseFilters(sp);
  const d = await dashboardData(f, clubs);
  const k = d.kpi;
  return (
    <div>
      {sp.denied && <div className="card mb-4 border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">ليست لديك صلاحية للوصول إلى الصفحة المطلوبة.</div>}
      <PageHeader title={`مرحباً ${user.fullName.split(" ")[0]} 👋`} subtitle={`مؤشرات الفترة من ${fmtDate(f.from)} إلى ${fmtDate(f.to)}${clubs ? " · ضمن نطاق صلاحياتك" : ""}`} />
      <FilterBar clubs={lists.clubs} specs={lists.specs} sp={sp} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="إجمالي الأعضاء" value={k.totalMembers} icon="Users" tone="navy" />
        <Stat label="الأعضاء النشطون" value={k.activeMembers} icon="Activity" tone="green" hint={k.engagementRate != null ? `معدل التفاعل ${k.engagementRate}%` : undefined} />
        <Stat label="الطلبات الجديدة" value={k.newApps} icon="ClipboardList" tone="blue" hint={`${k.pendingApps} بانتظار القرار`} />
        <Stat label="الطلبات المقبولة" value={k.acceptedApps} icon="BadgeCheck" tone="teal" />
        <Stat label="الأندية والمجتمعات" value={k.clubsCount} icon="Building" tone="violet" />
        <Stat label="المجالات التخصصية" value={k.specsCount} icon="Shapes" tone="amber" />
        <Stat label="الفعاليات" value={k.eventsCount} icon="CalendarDays" tone="blue" hint={`${k.regs} تسجيل مؤكد`} />
        <Stat label="نسبة الحضور" value={k.attendanceRate != null ? `${k.attendanceRate}%` : "—"} icon="CalendarCheck" tone="green" hint={`${k.posts} مشاركة مجتمعية`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="طلبات العضوية أسبوعياً"><TrendChart data={d.appsTrend} label="طلبات" /></Card>
        <Card title="الأعضاء النشطون في الأندية والمجتمعات"><BarsChart data={d.byClub} label="أعضاء" horizontal color="#1D4ED8" /></Card>
        <Card title="الفعاليات حسب النوع"><BarsChart data={d.byType} label="فعاليات" horizontal color="#0E9FB0" /></Card>
        <Card title="نسبة الحضور في آخر الفعاليات (%)"><BarsChart data={d.eventAttendance} label="نسبة الحضور %" horizontal color="#059669" /></Card>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="توزيع الأعضاء حسب الجهة">
          <ul className="divide-y divide-line">{d.byCommunity.map((c) => <li key={c.name} className="flex items-center justify-between py-2.5 text-sm"><span className="flex items-center gap-2">{c.name}<Badge tone={c.kind === "community" ? "violet" : "blue"}>{CLUB_KIND[c.kind]}</Badge></span><span className="font-bold tabular-nums">{c.c}</span></li>)}</ul>
        </Card>
        <Card title="توزيع الأعضاء حسب الجنس"><BarsChart data={d.byGender} label="أعضاء" color="#12305A" /></Card>
      </div>
    </div>
  );
}
