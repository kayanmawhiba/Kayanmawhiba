"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { ActionForm, Submit } from "@/components/client";
import { saveQuestion } from "@/app/actions/admin/config";
import { QUESTION_TYPE } from "@/lib/labels";

type W = { interestId: string; weight: number };
type Opt = { id?: string; text: string; weights: W[] };
export type QInit = { id?: string; type: string; text: string; helpText?: string | null; scaleMax: number; required: boolean; sortOrder: number; options: Opt[]; scaleWeights: W[] };

function Weights({ value, onChange, interests }: { value: W[]; onChange: (w: W[]) => void; interests: { id: string; name: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((w, i) => (
        <span key={i} className="flex items-center gap-1 rounded-lg bg-surface-2 px-1.5 py-1">
          <select value={w.interestId} onChange={(e) => onChange(value.map((x, j) => j === i ? { ...x, interestId: e.target.value } : x))} className="bg-transparent text-xs outline-none">
            <option value="">اهتمام...</option>{interests.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}</select>
          <input type="number" step="0.5" value={w.weight} onChange={(e) => onChange(value.map((x, j) => j === i ? { ...x, weight: Number(e.target.value) } : x))} className="w-12 rounded bg-surface px-1 text-xs" aria-label="الوزن" />
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="حذف"><X className="size-3" /></button>
        </span>
      ))}
      <button type="button" className="rounded-lg border border-dashed border-line px-2 py-1 text-xs text-muted hover:text-ink" onClick={() => onChange([...value, { interestId: "", weight: 1 }])}>+ وزن</button>
    </div>
  );
}

export function QuestionEditor({ testId, init, interests }: { testId: string; init?: QInit; interests: { id: string; name: string }[] }) {
  const [type, setType] = useState(init?.type ?? "mcq");
  const [options, setOptions] = useState<Opt[]>(init?.options.length ? init.options : [{ text: "", weights: [] }, { text: "", weights: [] }]);
  const [scaleW, setScaleW] = useState<W[]>(init?.scaleWeights ?? []);
  return (
    <ActionForm action={saveQuestion} resetOnSuccess={!init} className="space-y-3">
      <input type="hidden" name="testId" value={testId} />{init?.id && <input type="hidden" name="id" value={init.id} />}
      <input type="hidden" name="options" value={JSON.stringify(options)} /><input type="hidden" name="scaleWeights" value={JSON.stringify(scaleW)} />
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="sm:col-span-3"><span className="label">نص السؤال *</span><input name="text" required defaultValue={init?.text} className="input" /></label>
        <label><span className="label">النوع</span><select name="type" value={type} onChange={(e) => setType(e.target.value)} className="input">{Object.entries(QUESTION_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="sm:col-span-2"><span className="label">توضيح</span><input name="helpText" defaultValue={init?.helpText ?? ""} className="input" /></label>
        <label><span className="label">الترتيب</span><input type="number" name="sortOrder" defaultValue={init?.sortOrder ?? 0} className="input" /></label>
        {type === "scale" ? <label><span className="label">أعلى درجة في المقياس</span><input type="number" name="scaleMax" min={2} max={10} defaultValue={init?.scaleMax ?? 5} className="input" /></label> : <input type="hidden" name="scaleMax" value="5" />}
      </div>
      {type === "scale" ? (
        <div className="rounded-xl bg-surface-2/60 p-3"><div className="mb-2 text-xs text-muted">كل درجة في المقياس تضيف (الدرجة ÷ أعلى درجة × الوزن) للاهتمام المرتبط.</div><Weights value={scaleW} onChange={setScaleW} interests={interests} /></div>
      ) : (
        <div className="space-y-2">
          <div className="text-xs text-muted">الخيارات وأوزانها: اختيار الخيار يضيف وزنه لكل اهتمام مرتبط به.</div>
          {options.map((o, i) => (
            <div key={i} className="rounded-xl border border-line p-2.5">
              <div className="flex gap-2"><input value={o.text} onChange={(e) => setOptions(options.map((x, j) => j === i ? { ...x, text: e.target.value } : x))} className="input !py-2" placeholder={`الخيار ${i + 1}`} />
                <button type="button" className="btn-ghost !px-2" aria-label="حذف الخيار" onClick={() => setOptions(options.filter((_, j) => j !== i))}><X className="size-4" /></button></div>
              <div className="mt-2"><Weights value={o.weights} onChange={(w) => setOptions(options.map((x, j) => j === i ? { ...x, weights: w } : x))} interests={interests} /></div>
            </div>
          ))}
          <button type="button" className="btn-outline btn-sm" onClick={() => setOptions([...options, { text: "", weights: [] }])}><Plus className="size-3" />خيار</button>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="required" defaultChecked={init?.required ?? true} className="accent-brand-600" />إجابة إلزامية</label>
      <Submit className="btn-primary btn-sm">{init ? "حفظ السؤال" : "إضافة السؤال"}</Submit>
    </ActionForm>
  );
}
