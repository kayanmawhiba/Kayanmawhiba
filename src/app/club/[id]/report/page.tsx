import { notFound } from "next/navigation";
import { Download, Filter } from "lucide-react";
import { requireClub } from "../guard";
import { dashboardData, parseFilters } from "@/server/services/analytics";
import { clubSpecs, clubSpecStats } from "@/server/services/club-workspace";
import { Card, PageHeader, Stat, TableWrap } from "@/components/ui";
import { BarsChart, TrendChart } from "@/components/charts";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "تقرير النادي" };

const EXPORTS = [["members", "الأعضاء"], ["applications", "طلبات العضوية"], ["events", "الفعاليات والحضور"], ["specializations", "المجالات"], ["diagnostics", "نتائج التشخيص"]] as const;

export default async function ClubReport({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { access, club } = await requireClub(id);
  if (!access.can("reports.view", { clubId: id })) notFound();
  const specs = await clubSpecs(id);
  if (sp.spec && !specs.some((s) => s.id === sp.spec)) sp.spec = undefined;
  const f = parseFilters({ ...sp, club: id });
  const [d, specStats] = await Promise.all([dashboardData(f, [id]), clubSpecStats(id)]);
  const k = d.kpi;
  const qs = new URLSearchParams(Object.entries({ club: id, spec: sp.spec, range: sp.range, from: sp.from, to: sp.to }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader title={`تقرير ${club.name}`} subtitle={`الفترة من ${fmtDate(f.from)} إلى ${fmtDate(f.to)}`} />
      <form className="card mb-6 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-44 flex-1"><span className="label text-xs">مجموعة الاهتمام</span>
          <select name="spec" defaultValue={sp.spec ?? ""} className="input"><option value="">كل النادي</option>{specs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label><span className="label text-xs">الفترة</span>
          <select name="range" defaultValue={sp.range ?? "90"} className="input"><option value="7">آخر 7 أيام</option><option value="30">آخر 30 يوماً</option><option value="90">آخر 90 يوماً</option><option value="365">آخر سنة</option></select></label>
        <label><span className="label text-xs">من</span><input type="date" name="from" defaultValue={sp.from} className="input" /></label>
        <label><span className="label text-xs">إلى</span><input type="date" name="to" defaultValue={sp.to} className="input" /></label>
        <button className="btn-primary"><Filter className="size-4" />تطبيق</button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="الأعضاء" value={k.totalMembers} icon="Users" tone="navy" />
        <Stat label="النشطون في الفترة" value={k.activeMembers} icon="Activity" tone="green" hint={k.engagementRate != null ? `معدل التفاعل ${k.engagementRate}%` : undefined} />
        <Stat label="الفعاليات" value={k.eventsCount} icon="CalendarDays" tone="blue" hint={`${k.regs} تسجيل مؤكد`} />
        <Stat label="نسبة الحضور" value={k.attendanceRate != null ? `${k.attendanceRate}%` : "—"} icon="CalendarCheck" tone="teal" hint={`${k.posts} مشاركة مجتمعية`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="طلبات العضوية أسبوعياً"><TrendChart data={d.appsTrend} label="طلبات" /></Card>
        <Card title="نسبة الحضور في آخر الفعاليات (%)"><BarsChart data={d.eventAttendance} label="نسبة الحضور %" horizontal color="#059669" /></Card>
        <Card title="الفعاليات حسب النوع"><BarsChart data={d.byType} label="فعاليات" horizontal color="#0E9FB0" /></Card>
        <Card title="الأعضاء حسب الجنس"><BarsChart data={d.byGender} label="أعضاء" color="#12305A" /></Card>
      </div>
      <Card title="مجموعات الاهتمام" className="mt-6" bodyClass="p-0">
        <TableWrap><table className="table"><thead><tr><th>المجال</th><th>المشرف</th><th>الأعضاء</th><th>طلبات معلّقة</th><th>المجموعات</th><th>فعاليات (30 يوماً)</th><th>مشاركات (30 يوماً)</th></tr></thead>
          <tbody>{specStats.map((s) => <tr key={s.id}><td className="font-medium">{s.name}</td><td className="text-xs">{s.supervisor ?? "—"}</td><td className="tabular-nums">{s.members}</td><td className="tabular-nums">{s.pending}</td><td className="tabular-nums">{s.groups}</td><td className="tabular-nums">{s.events30}</td><td className="tabular-nums">{s.posts30}</td></tr>)}</tbody>
        </table></TableWrap>
      </Card>
      <Card title="تصدير البيانات (CSV)" className="mt-6">
        <p className="mb-3 text-sm text-muted">ملفات مقيدة بهذا النادي وبالمرشحات المحددة أعلاه، وتُسجّل عملية التصدير في سجل العمليات.</p>
        <div className="flex flex-wrap gap-2">{EXPORTS.map(([key, label]) => <a key={key} href={`/api/v1/reports/${key}?${qs}`} className="btn-outline btn-sm"><Download className="size-4" />{label}</a>)}</div>
      </Card>
    </div>
  );
}
