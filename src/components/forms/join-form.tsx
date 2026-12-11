"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import type { InferSelectModel } from "drizzle-orm";
import type { formFields } from "@/server/db/schema";
import { DynamicField, type InterestOpt } from "./dynamic-field";
import { FormMessage } from "@/components/client";
import { applyAction } from "@/app/actions/auth";
import { ageFrom, cn } from "@/lib/utils";

type Field = InferSelectModel<typeof formFields>;

export function JoinForm({ fields, interests, clubs, guardianUnder }: {
  fields: Field[]; interests: InterestOpt[]; clubs: { id: string; name: string }[]; guardianUnder: number;
}) {
  const [state, act, pending] = useActionState(applyAction, {});
  const router = useRouter();
  const [birth, setBirth] = useState("");
  const [step, setStep] = useState(0);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => { if (state.redirect) router.push(state.redirect); }, [state, router]);

  const sections = [...new Set(fields.map((f) => f.section))];
  const age = ageFrom(birth || null);
  const needsGuardian = age != null && age < guardianUnder;
  const steps = [...sections, "الحساب والموافقات"];

  const validateStep = () => {
    const el = stepRefs.current[step];
    if (!el) return true;
    for (const input of el.querySelectorAll<HTMLInputElement>("input,select,textarea")) {
      if (!input.checkValidity()) { input.reportValidity(); return false; }
    }
    return true;
  };

  return (
    <form action={act} className="card overflow-hidden" noValidate={false}>
      <div className="border-b border-line bg-surface-2/60 px-6 py-4">
        <ol className="flex gap-2 overflow-x-auto">
          {steps.map((s, i) => (
            <li key={s} className={cn("flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium",
              i === step ? "bg-navy-900 text-white dark:bg-brand-600" : i < step ? "bg-teal-brand/15 text-teal-brand" : "text-muted")}>
              <span className="grid size-5 place-items-center rounded-full bg-white/20 text-[11px]">{i + 1}</span>{s}
            </li>
          ))}
        </ol>
      </div>
      <div className="p-6">
        {sections.map((sec, i) => (
          <div key={sec} ref={(el) => { stepRefs.current[i] = el; }} className={cn("grid gap-4 sm:grid-cols-2", i !== step && "hidden")}>
            {fields.filter((f) => f.section === sec).map((f) => (
              <DynamicField key={f.id} f={f} interests={interests} onChange={f.key === "birth_date" ? setBirth : undefined} />
            ))}
            {sec === sections[0] && needsGuardian && (
              <fieldset className="sm:col-span-2 rounded-2xl border border-amber-300/60 bg-amber-50/60 p-4 dark:bg-amber-500/5">
                <legend className="px-2 text-sm font-semibold text-amber-700 dark:text-amber-300">بيانات ولي الأمر (مطلوبة لمن هم دون {guardianUnder} سنة)</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label><span className="label">اسم ولي الأمر *</span><input name="guardian_name" required className="input" /></label>
                  <label><span className="label">صلة القرابة</span><input name="guardian_relation" className="input" placeholder="الأب، الأم..." /></label>
                  <label><span className="label">جوال ولي الأمر *</span><input name="guardian_phone" type="tel" required dir="ltr" className="input" /></label>
                  <label><span className="label">بريد ولي الأمر</span><input name="guardian_email" type="email" dir="ltr" className="input" /></label>
                  <label className="sm:col-span-2 flex items-start gap-2 text-sm"><input type="checkbox" name="guardian_consent" required className="mt-1 size-4 accent-brand-600" />
                    أقر بصفتي ولي الأمر بموافقتي على تسجيل ابني/ابنتي في المنصة ومعالجة بياناته وفق سياسة الخصوصية.</label>
                </div>
              </fieldset>
            )}
          </div>
        ))}
        <div ref={(el) => { stepRefs.current[sections.length] = el; }} className={cn("grid gap-4 sm:grid-cols-2", step !== sections.length && "hidden")}>
          {clubs.length > 0 && (
            <label className="sm:col-span-2"><span className="label">الجهة التي ترغب الانضمام إليها (اختياري)</span>
              <select name="requested_club_id" className="input" defaultValue=""><option value="">دع المختصين يوجهونني للأنسب</option>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              <span className="mt-1 block text-xs text-muted">القبول في النادي ليس تلقائياً، بل يتم بعد المراجعة والتشخيص.</span>
            </label>
          )}
          <label><span className="label">كلمة المرور *</span><input name="password" type="password" required minLength={8} autoComplete="new-password" dir="ltr" className="input" /><span className="mt-1 block text-xs text-muted">8 أحرف على الأقل وتتضمن حروفاً وأرقاماً</span></label>
          <label><span className="label">تأكيد كلمة المرور *</span><input name="password_confirm" type="password" required minLength={8} autoComplete="new-password" dir="ltr" className="input" /></label>
          <label className="sm:col-span-2 flex items-start gap-2 text-sm"><input type="checkbox" name="accept_terms" required className="mt-1 size-4 accent-brand-600" />أوافق على <Link href="/terms" target="_blank" className="text-brand-600 underline">شروط الاستخدام</Link></label>
          <label className="sm:col-span-2 flex items-start gap-2 text-sm"><input type="checkbox" name="accept_privacy" required className="mt-1 size-4 accent-brand-600" />أوافق على <Link href="/terms" target="_blank" className="text-brand-600 underline">سياسة الخصوصية</Link> ومعالجة بياناتي لأغراض الرعاية والتوجيه</label>
        </div>
        <FormMessage state={state} />
      </div>
      <div className="flex items-center justify-between border-t border-line px-6 py-4">
        <button type="button" className={cn("btn-outline", step === 0 && "invisible")} onClick={() => setStep((s) => s - 1)}><ArrowRight className="size-4" />السابق</button>
        {step < steps.length - 1
          ? <button type="button" className="btn-primary" onClick={() => validateStep() && setStep((s) => s + 1)}>التالي<ArrowLeft className="size-4" /></button>
          : <button type="submit" disabled={pending} className="btn-accent px-6">{pending ? <><Loader2 className="size-4 animate-spin" />جارٍ الإرسال...</> : "إرسال طلب الانضمام"}</button>}
      </div>
    </form>
  );
}
