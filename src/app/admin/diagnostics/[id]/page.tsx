import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { loadTest } from "@/server/services/diagnostics";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { QuestionEditor } from "@/components/admin/question-editor";
import { saveTest, deleteTest, deleteQuestion } from "@/app/actions/admin/config";
import { QUESTION_TYPE } from "@/lib/labels";

export default async function TestEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePermission("diagnostics.manage");
  const t = await loadTest(id);
  if (!t) notFound();
  const interests = await db.select({ id: schema.interests.id, name: schema.interests.name }).from(schema.interests).where(eq(schema.interests.active, true)).orderBy(asc(schema.interests.sortOrder));
  const iname = (x: string) => interests.find((i) => i.id === x)?.name ?? "—";
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/admin/diagnostics", label: "الاختبارات" }} title={t.test.title} subtitle={`${t.questions.length} سؤال · الأبعاد هي «الاهتمامات» المعرفة في الإعدادات، والتوصيات تُشتق من ارتباط المجالات بها`} />
      <Card title="إعدادات الاختبار">
        <ActionForm action={saveTest} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="id" value={id} />
          <Field label="العنوان"><input name="title" required defaultValue={t.test.title} className="input" /></Field>
          <Field label="التعليمات"><input name="instructions" defaultValue={t.test.instructions ?? ""} className="input" /></Field>
          <Field label="الوصف" className="sm:col-span-2"><textarea name="description" rows={2} defaultValue={t.test.description ?? ""} className="input" /></Field>
          <div className="flex flex-wrap gap-4 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={t.test.active} className="accent-brand-600" />نشط</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isDefault" defaultChecked={t.test.isDefault} className="accent-brand-600" />الاختبار الافتراضي للمنضمين</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="showResultToMember" defaultChecked={t.test.showResultToMember} className="accent-brand-600" />إظهار النتيجة للعضو</label>
          </div>
          <div className="flex gap-2"><Submit className="btn-primary btn-sm">حفظ</Submit></div>
        </ActionForm>
        <ActionForm action={deleteTest} confirm="حذف الاختبار؟" className="mt-3"><input type="hidden" name="id" value={id} /><Submit className="btn-ghost btn-sm text-red-600">حذف الاختبار</Submit></ActionForm>
      </Card>
      <div className="space-y-3">
        {t.questions.map((q, i) => (
          <details key={q.id} className="card">
            <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-navy-900 text-xs font-bold text-white dark:bg-brand-600">{i + 1}</span>
              <div className="flex-1"><div className="font-medium">{q.text}</div>
                <div className="mt-1 flex flex-wrap gap-1"><Badge tone="blue">{QUESTION_TYPE[q.type]}</Badge>{[...new Set(q.weights.map((w) => w.interestId))].map((x) => <Badge key={x} tone="teal">{iname(x)}</Badge>)}</div></div>
            </summary>
            <div className="border-t border-line p-4">
              <QuestionEditor testId={id} interests={interests} init={{ id: q.id, type: q.type, text: q.text, helpText: q.helpText, scaleMax: q.scaleMax, required: q.required, sortOrder: q.sortOrder,
                options: q.options.map((o) => ({ id: o.id, text: o.text, weights: q.weights.filter((w) => w.optionId === o.id).map((w) => ({ interestId: w.interestId, weight: w.weight })) })),
                scaleWeights: q.weights.filter((w) => !w.optionId).map((w) => ({ interestId: w.interestId, weight: w.weight })) }} />
              <ActionForm action={deleteQuestion} confirm="حذف السؤال؟" className="mt-3"><input type="hidden" name="id" value={q.id} /><Submit className="btn-ghost btn-sm text-red-600">حذف السؤال</Submit></ActionForm>
            </div>
          </details>
        ))}
      </div>
      <Card title="إضافة سؤال إلى البنك"><QuestionEditor testId={id} interests={interests} init={undefined} /></Card>
    </div>
  );
}
