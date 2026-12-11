import { Download } from "lucide-react";
import { requirePermission } from "@/server/rbac";
import { allowedClubs, parseFilters } from "@/server/services/analytics";
import { buildReport, REPORT_KEYS, type ReportKey } from "@/server/services/reports";
import { scopedLists } from "@/server/services/scope-lists";
import { Empty, PageHeader, Tabs, TableWrap } from "@/components/ui";
import { FilterBar } from "@/components/admin-filters";
import { BarsChart } from "@/components/charts";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "التقارير والتحليلات" };
const TAB_LABEL: Record<ReportKey, string> = { members: "الأعضاء", applications: "طلبات العضوية", events: "الفعاليات والحضور", specializations: "المجالات", diagnostics: "الميول والتشخيص" };

export default async function ReportsAdmin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { access } = await requirePermission("reports.view");
  const clubs = allowedClubs(access, "reports.view");
  const lists = await scopedLists(access, "reports.view");
  if (sp.club && clubs && !clubs.includes(sp.club)) sp.club = undefined;
  if (sp.spec && !lists.specs.some((s) => s.id === sp.spec)) sp.spec = undefined;
  const kind = (REPORT_KEYS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as ReportKey) : "members";
  const f = parseFilters(sp);
  const r = await buildReport(kind, f, clubs, 500);
  const qs = (extra: Record<string, string>) => new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v) as [string, string][]), ...extra }).toString();
  const chart = kind === "events" ? r.rows.filter((x) => x.attendance_rate != null).slice(0, 10).map((x) => ({ x: String(x.title).slice(0, 26), y: Number(x.attendance_rate) }))
    : kind === "diagnostics" ? r.rows.map((x) => ({ x: String(x.interest), y: Number(x.avg_score) }))
    : kind === "specializations" ? r.rows.map((x) => ({ x: String(x.name), y: Number(x.members) })) : null;
  return (
    <div>
      <PageHeader title="التقارير والتحليلات" subtitle={`الفترة ${fmtDate(f.from)} — ${fmtDate(f.to)}${clubs ? " · ضمن نطاق صلاحياتك" : ""}`}
        actions={<a href={`/api/v1/reports/${kind}?${qs({})}`} className="btn-outline"><Download className="size-4" />تصدير CSV</a>} />
      <FilterBar clubs={lists.clubs} specs={lists.specs} sp={sp} extra={<input type="hidden" name="tab" value={kind} />} />
      <Tabs active={kind} tabs={REPORT_KEYS.map((k) => ({ key: k, label: TAB_LABEL[k], href: `?${qs({ tab: k })}` }))} />
      <p className="mb-3 text-sm text-muted">{r.description} — {r.rows.length} سجل{r.rows.length >= 500 ? " (يُعرض أول 500، صدّر CSV للكامل)" : ""}</p>
      {chart && chart.length > 0 && <div className="card mb-4 p-4"><BarsChart data={chart} horizontal label={kind === "specializations" ? "أعضاء" : "%"} color="#0E9FB0" /></div>}
      {r.rows.length === 0 ? <Empty title="لا توجد بيانات للفترة والنطاق المحددين" icon="ChartColumn" /> : (
        <TableWrap><table className="table"><thead><tr>{r.columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead><tbody>
          {r.rows.map((row, i) => <tr key={i}>{r.columns.map((c) => <td key={c.key} className={typeof row[c.key] === "number" ? "tabular-nums" : ""}>{row[c.key] == null || row[c.key] === "" ? "—" : String(row[c.key])}</td>)}</tr>)}
        </tbody></table></TableWrap>)}
    </div>
  );
}
