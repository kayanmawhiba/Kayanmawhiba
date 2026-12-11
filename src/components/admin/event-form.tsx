import type { EventFull } from "@/server/services/events";
import { ActionForm, Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { saveEventAction } from "@/app/actions/admin/events";
import { EVENT_STRUCTURE, REG_LEVEL, REG_MODE } from "@/lib/labels";
import { toLocalInput } from "@/lib/utils";

type Opt = { id: string; name: string };
export function EventForm({ ev, types, clubs, specs, groups, canAll, preset }: { ev?: EventFull; types: (Opt & { defaultStructure: string })[]; clubs: Opt[]; specs: Opt[]; groups: Opt[]; canAll: boolean; preset?: { type: string; id: string } }) {
  const has = (t: string, id: string) => ev ? ev.targets.some((x) => x.targetType === t && x.targetId === id) : preset?.type === t && preset.id === id;
  const chip = "cursor-pointer rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:text-white";
  return (
    <ActionForm action={saveEventAction} className="space-y-6">
      {ev && <input type="hidden" name="id" value={ev.id} />}
      <section className="card p-5"><h2 className="mb-4 font-semibold">بيانات الفعالية</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="العنوان *" className="sm:col-span-2"><input name="title" required defaultValue={ev?.title} className="input" /></Field>
          <Field label="نوع الفعالية"><select name="typeId" defaultValue={ev?.typeId ?? ""} className="input"><option value="">—</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
          <Field label="طبيعة الفعالية" hint="لا يرتبط النوع بعدد المكونات؛ تضيف المكونات بحرية بعد الإنشاء"><select name="structure" defaultValue={ev?.structure ?? "single"} className="input">{Object.entries(EVENT_STRUCTURE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="ملخص قصير" className="sm:col-span-2"><input name="summary" defaultValue={ev?.summary ?? ""} className="input" /></Field>
          <Field label="الوصف التفصيلي" className="sm:col-span-2"><textarea name="description" rows={4} defaultValue={ev?.description ?? ""} className="input" /></Field>
          <Field label="البداية"><input type="datetime-local" name="startAt" defaultValue={toLocalInput(ev?.startAt)} className="input" /></Field>
          <Field label="النهاية"><input type="datetime-local" name="endAt" defaultValue={toLocalInput(ev?.endAt)} className="input" /></Field>
          <Field label="المكان"><input name="location" defaultValue={ev?.location ?? ""} className="input" /></Field>
          <Field label="رابط الاجتماع الافتراضي"><input name="onlineUrl" type="url" dir="ltr" defaultValue={ev?.onlineUrl ?? ""} className="input" /></Field>
          <Field label="صورة الغلاف"><input type="file" name="cover" accept="image/*" className="input" /></Field>
        </div>
      </section>
      <section className="card p-5"><h2 className="mb-1 font-semibold">نطاق الاستهداف</h2><p className="mb-4 text-xs text-muted">الفعالية مستقلة عن هيكل النادي: يمكن توجيهها لعدة أندية ومجالات ومجموعات معاً.</p>
        {canAll && <label className="mb-4 flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="target_all" defaultChecked={ev?.targets.some((t) => t.targetType === "all")} className="size-4 accent-brand-600" />جميع الأعضاء المؤهلين في المنصة</label>}
        <div className="space-y-4">
          {clubs.length > 0 && <div><span className="label text-xs">المجتمعات</span><div className="flex flex-wrap gap-2">{clubs.map((c) => <label key={c.id} className={`${chip} has-[:checked]:bg-violet-600`}><input type="checkbox" name="target_club" value={c.id} defaultChecked={has("club", c.id)} className="sr-only" />{c.name}</label>)}</div></div>}
          {specs.length > 0 && <div><span className="label text-xs">مجموعات الاهتمام</span><div className="flex flex-wrap gap-2">{specs.map((c) => <label key={c.id} className={`${chip} has-[:checked]:bg-teal-brand`}><input type="checkbox" name="target_specialization" value={c.id} defaultChecked={has("specialization", c.id)} className="sr-only" />{c.name}</label>)}</div></div>}
          {groups.length > 0 && <div><span className="label text-xs">المجموعات</span><div className="flex flex-wrap gap-2">{groups.map((c) => <label key={c.id} className={`${chip} has-[:checked]:bg-brand-600`}><input type="checkbox" name="target_group" value={c.id} defaultChecked={has("group", c.id)} className="sr-only" />{c.name}</label>)}</div></div>}
        </div>
      </section>
      <section className="card p-5"><h2 className="mb-1 font-semibold">شروط الأهلية</h2><p className="mb-4 text-xs text-muted">منفصلة عن النطاق: مثلاً فعالية مشتركة بين عدة أندية لكنها لفئة عمرية أو جنس محدد.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="الجنس"><select name="eligibleGender" defaultValue={ev?.eligibleGender ?? "both"} className="input"><option value="both">ذكور وإناث</option><option value="male">ذكور</option><option value="female">إناث</option></select></Field>
          <Field label="العمر الأدنى"><input type="number" name="eligibleMinAge" min={0} defaultValue={ev?.eligibleMinAge ?? ""} className="input" /></Field>
          <Field label="العمر الأعلى"><input type="number" name="eligibleMaxAge" min={0} defaultValue={ev?.eligibleMaxAge ?? ""} className="input" /></Field>
          <Field label="ملاحظات الأهلية" className="sm:col-span-3"><input name="eligibilityNotes" defaultValue={ev?.eligibilityNotes ?? ""} className="input" /></Field>
        </div>
      </section>
      <section className="card p-5"><h2 className="mb-4 font-semibold">التسجيل</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="طريقة التسجيل"><select name="registrationMode" defaultValue={ev?.registrationMode ?? "auto"} className="input">{Object.entries(REG_MODE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="مستوى التسجيل"><select name="registrationLevel" defaultValue={ev?.registrationLevel ?? "event"} className="input">{Object.entries(REG_LEVEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="الطاقة الاستيعابية للفعالية" hint="فارغ = غير محددة. لكل مكون طاقته المستقلة"><input type="number" name="capacity" min={1} defaultValue={ev?.capacity ?? ""} className="input" /></Field>
          <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" name="waitlistEnabled" defaultChecked={ev?.waitlistEnabled ?? true} className="size-4 accent-brand-600" />تفعيل قائمة الانتظار عند اكتمال العدد</label>
          <Field label="يفتح التسجيل"><input type="datetime-local" name="registrationOpensAt" defaultValue={toLocalInput(ev?.registrationOpensAt)} className="input" /></Field>
          <Field label="يغلق التسجيل"><input type="datetime-local" name="registrationClosesAt" defaultValue={toLocalInput(ev?.registrationClosesAt)} className="input" /></Field>
        </div>
      </section>
      <section className="card p-5"><h2 className="mb-4 font-semibold">الشهادات</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="certificateEnabled" defaultChecked={ev?.certificateEnabled} className="size-4 accent-brand-600" />إصدار شهادات مشاركة</label>
          <Field label="الحد الأدنى لنسبة الحضور %"><input type="number" name="certificateMinAttendance" min={0} max={100} defaultValue={ev?.certificateMinAttendance ?? 75} className="input" /></Field>
          <Field label="عنوان الشهادة"><input name="certificateTitle" defaultValue={ev?.certificateTitle ?? ""} className="input" placeholder="تلقائي من عنوان الفعالية" /></Field>
        </div>
      </section>
      <Submit className="btn-primary px-8">{ev ? "حفظ الفعالية" : "إنشاء الفعالية"}</Submit>
    </ActionForm>
  );
}
