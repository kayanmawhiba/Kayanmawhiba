import type { InferSelectModel } from "drizzle-orm";
import type { specializations } from "@/server/db/schema";
import { ActionForm, Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { saveSpecialization } from "@/app/actions/admin/structure";

export function SpecForm({ spec, clubs, interests, selected, users, defaultClub, limited }: {
  /** مشرف المجموعة: لا يغيّر المجتمع ولا المشرف ولا الحالة */
  limited?: boolean;
  spec?: InferSelectModel<typeof specializations>; clubs: { id: string; name: string }[]; interests: { id: string; name: string }[]; selected: string[]; users: { id: string; fullName: string }[]; defaultClub?: string;
}) {
  return (
    <ActionForm action={saveSpecialization} className="card space-y-4 p-5">
      {spec && <input type="hidden" name="id" value={spec.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="اسم المجال *"><input name="name" required defaultValue={spec?.name} className="input" /></Field>
        <Field label="المجتمع التابعة له *">{limited && <input type="hidden" name="clubId" value={spec?.clubId} />}<select name="clubId" required defaultValue={spec?.clubId ?? defaultClub} disabled={limited} className="input">{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="الوصف" className="sm:col-span-2"><textarea name="description" rows={3} defaultValue={spec?.description ?? ""} className="input" /></Field>
        <Field label="الأهداف" className="sm:col-span-2"><textarea name="goals" rows={2} defaultValue={spec?.goals ?? ""} className="input" /></Field>
        <Field label="المشرف المسؤول" hint={limited ? "يغيّره مشرف المجتمع أو إدارة النادي" : "يُمنح دور «مشرف مجموعة اهتمام» تلقائياً"}><select name="supervisorUserId" defaultValue={spec?.supervisorUserId ?? ""} disabled={limited} className="input"><option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select></Field>
        <Field label="شروط الانضمام"><input name="joinConditions" defaultValue={spec?.joinConditions ?? ""} className="input" /></Field>
        <Field label="سياسة الانضمام"><select name="joinPolicy" defaultValue={spec?.joinPolicy ?? ""} className="input"><option value="">حسب إعداد النادي</option><option value="open">مفتوح</option><option value="approval">بموافقة المشرف</option><option value="assigned">إسناد فقط</option></select></Field>
        <Field label="الطاقة الاستيعابية"><input type="number" name="capacity" min={1} defaultValue={spec?.capacity ?? ""} className="input" /></Field>
        <Field label="اللون"><input type="color" name="color" defaultValue={spec?.color ?? "#2563EB"} className="input h-11 !p-1" /></Field>
        <Field label="الأيقونة" hint="اسم أيقونة Lucide مثل: cpu, microscope, rocket"><input name="icon" dir="ltr" defaultValue={spec?.icon ?? ""} className="input" /></Field>
        <Field label="صورة / هوية بصرية"><input type="file" name="image" accept="image/*" className="input" /></Field>
        <Field label="الترتيب"><input type="number" name="sortOrder" defaultValue={spec?.sortOrder ?? 0} className="input" /></Field>
      </div>
      <div><span className="label">الاهتمامات والمهارات المرتبطة (تُستخدم في توصيات التشخيص)</span><div className="flex flex-wrap gap-2">{interests.map((i) => (
        <label key={i.id} className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-teal-brand has-[:checked]:bg-teal-brand has-[:checked]:text-white"><input type="checkbox" name="interests" value={i.id} defaultChecked={selected.includes(i.id)} className="sr-only" />{i.name}</label>))}</div></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={spec?.active ?? true} disabled={limited} className="size-4 accent-brand-600" />نشط{limited && <span className="text-xs text-muted">(يغيّره مشرف المجتمع)</span>}</label>
      <Submit>{spec ? "حفظ" : "إنشاء المجال"}</Submit>
    </ActionForm>
  );
}
