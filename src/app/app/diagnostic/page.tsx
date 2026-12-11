import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Compass, Info, RotateCcw, Sparkles } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { loadTest } from "@/server/services/diagnostics";
import { Badge, Card, Empty, PageHeader, Progress } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { submitDiagnostic } from "@/app/actions/member";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "الاختبار التشخيصي" };

export default async function DiagnosticPage({ searchParams }: { searchParams: Promise<{ retake?: string; done?: string; welcome?: string; test?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const tests = await db.select().from(schema.diagnosticTests).where(eq(schema.diagnosticTests.active, true)).orderBy(desc(schema.diagnosticTests.isDefault));
  const results = await db.select().from(schema.diagnosticResults).where(eq(schema.diagnosticResults.userId, user.id)).orderBy(desc(schema.diagnosticResults.completedAt));
  const testId = sp.test ?? tests[0]?.id;
  const last = results.find((r) => r.testId === testId) ?? results[0];
  if (!tests.length && !last) return <Empty title="لا يوجد اختبار تشخيصي متاح حالياً" icon="Compass" />;

  if (last && !sp.retake && (sp.test ? last.testId === sp.test : true)) {
    const test = tests.find((t) => t.id === last.testId) ?? (await db.select().from(schema.diagnosticTests).where(eq(schema.diagnosticTests.id, last.testId)))[0];
    const ids = Object.keys(last.scores);
    const ints = ids.length ? await db.select().from(schema.interests).where(inArray(schema.interests.id, ids)) : [];
    const sorted = ints.map((i) => ({ ...i, score: last.scores[i.id] ?? 0 })).sort((a, b) => b.score - a.score);
    const show = test?.showResultToMember !== false;
    return (
      <div className="space-y-6">
        <PageHeader title="ملفي التشخيصي" subtitle={`${test?.title ?? ""} · ${fmtDateTime(last.completedAt)}`}
          actions={<Link href="?retake=1" className="btn-outline"><RotateCcw className="size-4" />إعادة الاختبار</Link>} />
        {sp.done && <div className="card flex items-center gap-3 border-emerald-300 bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"><Sparkles className="size-5" />أحسنت! اكتمل الاختبار. سيطّلع المختصون على ملفك لمساعدتك في التوجيه.</div>}
        <div className="flex items-start gap-3 rounded-2xl bg-brand-50 p-4 text-sm text-brand-700 dark:bg-brand-500/10 dark:text-brand-100"><Info className="mt-0.5 size-4 shrink-0" />هذه النتائج أداة مساعدة لاستكشاف ميولك وتوجيهك، وليست تشخيصاً نهائياً للموهبة.</div>
        {!show ? <Card><p className="text-sm text-muted">سيطلعك المختصون على نتائجك خلال المراجعة.</p></Card> : (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="خريطة اهتماماتك">
              <ul className="space-y-3">{sorted.map((i) => (
                <li key={i.id}><div className="mb-1 flex justify-between text-sm"><span>{i.name}</span><span className="font-semibold tabular-nums">{i.score}%</span></div><Progress value={i.score} /></li>))}</ul>
            </Card>
            <Card title="المقترح لك" icon={<Compass className="size-4 text-teal-brand" />}>
              {last.recommendations.length === 0 ? <p className="text-sm text-muted">لا توجد توصيات حالياً</p> : (
                <ul className="space-y-2">{last.recommendations.map((r, i) => (
                  <li key={r.type + r.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                    <span className={`grid size-8 place-items-center rounded-full text-sm font-bold ${i === 0 ? "bg-accent text-navy-900" : "bg-surface-2"}`}>{i + 1}</span>
                    <div className="flex-1"><div className="text-sm font-medium">{r.name}</div><Badge tone={r.type === "club" ? "violet" : "teal"}>{r.type === "club" ? "مجتمع" : "مجموعة اهتمام"}</Badge></div>
                    <span className="text-sm font-bold tabular-nums text-teal-brand">{r.score}%</span>
                  </li>))}</ul>
              )}
              <div className="mt-4 grid gap-2 sm:grid-cols-2"><Link href="/app/interests" className="btn-outline w-full">مجالات اهتماماتي</Link><Link href="/app/specializations/explore" className="btn-primary w-full">استكشف المجموعات</Link></div>
            </Card>
          </div>
        )}
      </div>
    );
  }

  const t = testId ? await loadTest(testId) : null;
  if (!t) return <Empty title="الاختبار غير متاح" icon="Compass" />;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t.test.title} subtitle={t.test.description ?? undefined} />
      {tests.length > 1 && <div className="flex flex-wrap gap-2">{tests.map((x) => <Link key={x.id} href={`?test=${x.id}&retake=1`} className={`chip px-3 py-1 ${x.id === t.test.id ? "bg-navy-900 text-white" : "bg-surface-2"}`}>{x.title}</Link>)}</div>}
      {t.test.instructions && <div className="flex items-start gap-3 rounded-2xl bg-brand-50 p-4 text-sm text-brand-700 dark:bg-brand-500/10 dark:text-brand-100"><Info className="mt-0.5 size-4 shrink-0" />{t.test.instructions}</div>}
      <ActionForm action={submitDiagnostic} className="space-y-4">
        <input type="hidden" name="testId" value={t.test.id} />
        {t.questions.map((q, qi) => (
          <fieldset key={q.id} className="card p-5">
            <legend className="sr-only">{q.text}</legend>
            <div className="mb-3 flex items-start gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-navy-900 text-sm font-bold text-white dark:bg-brand-600">{qi + 1}</span>
              <div><p className="font-semibold leading-7">{q.text}{q.required && <span className="text-red-500"> *</span>}</p>{q.helpText && <p className="text-xs text-muted">{q.helpText}</p>}
                <Badge tone="slate" className="mt-1">{q.type === "scale" ? "قيّم نفسك" : q.type === "multi" ? "اختر كل ما ينطبق" : q.type === "scenario" ? "موقف" : "اختر إجابة"}</Badge></div></div>
            {q.type === "scale" ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted">لا ينطبق</span>
                {Array.from({ length: q.scaleMax }, (_, i) => i + 1).map((n) => (
                  <label key={n} className="cursor-pointer"><input type="radio" name={`q_${q.id}_scale`} value={n} required={q.required} className="peer sr-only" />
                    <span className="grid size-11 place-items-center rounded-xl border border-line font-semibold transition peer-checked:border-teal-brand peer-checked:bg-teal-brand peer-checked:text-white peer-focus-visible:ring-4 peer-focus-visible:ring-teal-brand/30">{n}</span></label>
                ))}
                <span className="text-xs text-muted">ينطبق تماماً</span>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {q.type === "multi" && <input type="hidden" name="multi_ids" value={q.id} />}
                {q.options.map((o) => (
                  <label key={o.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 text-sm transition hover:bg-surface-2 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 dark:has-[:checked]:bg-brand-500/10">
                    <input type={q.type === "multi" ? "checkbox" : "radio"} name={`q_${q.id}`} value={o.id} required={q.type !== "multi" && q.required} className="size-4 accent-brand-600" />{o.text}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        ))}
        <Submit className="btn-accent w-full py-3 text-base" pendingText="جارٍ تحليل إجاباتك...">إرسال الإجابات ومعرفة النتيجة</Submit>
      </ActionForm>
    </div>
  );
}
