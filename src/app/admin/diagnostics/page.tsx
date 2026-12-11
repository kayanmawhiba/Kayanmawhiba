import Link from "next/link";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Card, Empty, Field, PageHeader, Tabs, TableWrap } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { saveTest } from "@/app/actions/admin/config";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "الاختبارات التشخيصية" };
export default async function DiagnosticsAdmin({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "tests" } = await searchParams;
  const { access } = await requirePermission("diagnostics.view_results");
  const canManage = access.isPlatform("diagnostics.manage");
  const tests = await db.select({ t: schema.diagnosticTests, q: sql<number>`(select count(*) from diagnostic_questions q where q.test_id=${schema.diagnosticTests.id})::int`, r: sql<number>`(select count(*) from diagnostic_results r where r.test_id=${schema.diagnosticTests.id})::int` }).from(schema.diagnosticTests).orderBy(desc(schema.diagnosticTests.isDefault));
  const scope = access.scope("diagnostics.view_results");
  const results = tab === "results" ? await db.select({ r: schema.diagnosticResults, name: schema.users.fullName, test: schema.diagnosticTests.title }).from(schema.diagnosticResults).innerJoin(schema.users, eq(schema.users.id, schema.diagnosticResults.userId)).innerJoin(schema.diagnosticTests, eq(schema.diagnosticTests.id, schema.diagnosticResults.testId))
    .where(scope.all ? undefined : scope.clubIds.size ? sql`exists (select 1 from memberships m where m.user_id=${schema.users.id} and m.club_id in ${[...scope.clubIds]})` : sql`false`).orderBy(desc(schema.diagnosticResults.completedAt)).limit(200) : [];
  const ints = results.length ? await db.select().from(schema.interests) : [];
  const top = (s: Record<string, number>) => Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${ints.find((i) => i.id === k)?.name ?? ""} ${v}%`);
  return (
    <div>
      <PageHeader title="الاختبارات التشخيصية" subtitle="أداة مساعدة للتوجيه والاستكشاف، وليست تشخيصاً نهائياً للموهبة" />
      <Tabs active={tab} tabs={[{ key: "tests", label: "الاختبارات وبنك الأسئلة", href: "?tab=tests", count: tests.length }, { key: "results", label: "النتائج", href: "?tab=results" }]} />
      {tab === "tests" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">{tests.length === 0 ? <Empty title="لا توجد اختبارات" icon="Compass" /> : tests.map(({ t, q, r }) => (
            <Link key={t.id} href={`/admin/diagnostics/${t.id}`} className="card card-hover flex items-center justify-between gap-3 p-4">
              <div><div className="flex items-center gap-2 font-semibold">{t.title}{t.isDefault && <Badge tone="amber">افتراضي</Badge>}{!t.active && <Badge tone="slate">موقوف</Badge>}</div><p className="mt-1 text-sm text-muted line-clamp-1">{t.description}</p></div>
              <div className="text-left text-xs text-muted"><div>{q} سؤال</div><div>{r} نتيجة</div></div></Link>))}</div>
          {canManage && <Card title="اختبار جديد"><ActionForm action={saveTest} className="space-y-3"><Field label="العنوان"><input name="title" required className="input" /></Field><Field label="الوصف"><textarea name="description" rows={2} className="input" /></Field>
            <input type="hidden" name="active" value="on" /><input type="hidden" name="showResultToMember" value="on" /><Submit className="btn-primary w-full">إنشاء</Submit></ActionForm></Card>}
        </div>
      )}
      {tab === "results" && (results.length === 0 ? <Empty title="لا توجد نتائج" icon="Compass" /> : (
        <TableWrap><table className="table"><thead><tr><th>العضو</th><th>الاختبار</th><th>أعلى الاهتمامات</th><th>أعلى توصية</th><th>التاريخ</th></tr></thead><tbody>
          {results.map(({ r, name, test }) => <tr key={r.id}><td><Link href={`/admin/members/${r.userId}`} className="text-brand-600">{name}</Link>{r.reviewerNotes && <div className="text-xs text-muted">📝 {r.reviewerNotes.slice(0, 50)}</div>}</td><td className="text-xs">{test}</td><td className="text-xs">{top(r.scores).join("، ")}</td><td className="text-xs">{r.recommendations[0]?.name ?? "—"}</td><td className="text-xs">{fmtDateTime(r.completedAt)}</td></tr>)}
        </tbody></table></TableWrap>
      ))}
    </div>
  );
}
