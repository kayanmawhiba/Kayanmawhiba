import type { InferSelectModel } from "drizzle-orm";
import type { clubs, clubSettings, interests as interestsT } from "@/server/db/schema";
import { ActionForm, Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { saveClub } from "@/app/actions/admin/structure";
import { ADMISSION, VISIBILITY } from "@/lib/labels";

type Club = InferSelectModel<typeof clubs>;
export function ClubForm({ club, settings, interests, selected, users, ageGroups }: {
  club?: Club; settings?: InferSelectModel<typeof clubSettings>; interests: InferSelectModel<typeof interestsT>[]; selected: string[];
  users: { id: string; fullName: string }[]; ageGroups: { name: string; minAge: number | null; maxAge: number | null }[];
}) {
  const s = settings;
  return (
    <ActionForm action={saveClub} className="space-y-6">
      {club && <input type="hidden" name="id" value={club.id} />}
      <section className="card p-5"><h2 className="mb-4 font-semibold">المعلومات الأساسية</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="اسم المجتمع *"><input name="name" required defaultValue={club?.name} className="input" /></Field>
          <Field label="دور المجتمع في هيكل النادي" hint="مجتمع واحد فقط لكل دور؛ يُستخدم لتصنيف الأعضاء ونقلهم"><select name="tier" defaultValue={club?.tier ?? ""} className="input"><option value="">مجتمع إضافي</option><option value="gifted">مجتمع الموهوبين (كيان موهبة)</option><option value="promising">مجتمع الواعدين بالموهبة</option></select></Field>
          <input type="hidden" name="kind" value={club?.kind ?? "community"} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="interestGroupsEnabled" defaultChecked={club?.interestGroupsEnabled ?? true} className="size-4 accent-brand-600" />يتيح مجموعات اهتمام ينضم إليها أعضاؤه</label>
          <Field label="الرؤية" className="sm:col-span-2"><textarea name="vision" rows={2} defaultValue={club?.vision ?? ""} className="input" /></Field>
          <Field label="الوصف التعريفي" className="sm:col-span-2"><textarea name="description" rows={3} defaultValue={club?.description ?? ""} className="input" /></Field>
          <Field label="الأهداف" className="sm:col-span-2"><textarea name="goals" rows={3} defaultValue={club?.goals ?? ""} className="input" /></Field>
          <Field label="تاريخ التأسيس"><input type="date" name="foundedAt" defaultValue={club?.foundedAt ?? ""} className="input" /></Field>
          <Field label="اللون التعريفي"><input type="color" name="color" defaultValue={club?.color ?? "#0E7490"} className="input h-11 !p-1" /></Field>
          <Field label="الشعار أو الصورة"><input type="file" name="logo" accept="image/*" className="input" /></Field>
          <Field label="ترتيب العرض"><input type="number" name="sortOrder" defaultValue={club?.sortOrder ?? 0} className="input" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={club?.active ?? true} className="size-4 accent-brand-600" />نشط</label>
        </div>
      </section>
      <section className="card p-5"><h2 className="mb-1 font-semibold">الجمهور المستهدف</h2><p className="mb-4 text-xs text-muted">الجنس والعمر خصائص للجمهور المستهدف وليست أنواعاً للمجتمعات.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="الجنس المستهدف"><select name="targetGender" defaultValue={club?.targetGender ?? "both"} className="input"><option value="both">ذكور وإناث</option><option value="male">ذكور</option><option value="female">إناث</option></select></Field>
          <Field label="العمر الأدنى"><input type="number" name="minAge" min={0} defaultValue={club?.minAge ?? ""} className="input" /></Field>
          <Field label="العمر الأعلى"><input type="number" name="maxAge" min={0} defaultValue={club?.maxAge ?? ""} className="input" /></Field>
        </div>
        {ageGroups.length > 0 && <p className="mt-2 text-xs text-muted">الفئات العمرية المعرفة: {ageGroups.map((a) => `${a.name} (${a.minAge ?? 0}–${a.maxAge ?? "+"})`).join("، ")}</p>}
        <div className="mt-4"><span className="label">مجالات الاهتمام المرتبطة بالمجتمع</span><div className="flex flex-wrap gap-2">{interests.map((i) => (
          <label key={i.id} className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-teal-brand has-[:checked]:bg-teal-brand has-[:checked]:text-white"><input type="checkbox" name="interests" value={i.id} defaultChecked={selected.includes(i.id)} className="sr-only" />{i.name}</label>))}</div></div>
      </section>
      <section className="card p-5"><h2 className="mb-4 font-semibold">العضوية والقبول</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="شروط العضوية" className="sm:col-span-2"><textarea name="membershipConditions" rows={2} defaultValue={club?.membershipConditions ?? ""} className="input" /></Field>
          <Field label="طريقة القبول"><select name="admissionMethod" defaultValue={club?.admissionMethod ?? "approval"} className="input">{Object.entries(ADMISSION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="الطاقة الاستيعابية" hint="اتركه فارغاً لعدم التحديد"><input type="number" name="capacity" min={1} defaultValue={club?.capacity ?? ""} className="input" /></Field>
          <Field label="مشرف المجتمع" hint="يُمنح دور «مشرف مجتمع» على هذا المجتمع تلقائياً"><select name="managerUserId" defaultValue={club?.managerUserId ?? ""} className="input"><option value="">— لم يُحدد —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select></Field>
          <Field label="الحد الأقصى لمجموعات الاهتمام لكل عضو" hint="فارغ = بلا حد"><input type="number" name="maxSpecializationsPerMember" min={1} defaultValue={s?.maxSpecializationsPerMember ?? ""} className="input" /></Field>
          <Field label="سياسة الانضمام لمجموعات الاهتمام"><select name="specializationJoinPolicy" defaultValue={s?.specializationJoinPolicy ?? "approval"} className="input"><option value="open">مفتوح للعضو</option><option value="approval">بموافقة المشرف</option><option value="assigned">إسناد من المشرف فقط</option></select></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allowMultiClubMembership" defaultChecked={s?.allowMultiClubMembership ?? true} className="size-4 accent-brand-600" />السماح بالعضوية في مجتمعات إضافية بالتزامن</label>
        </div>
      </section>
      <section className="card p-5"><h2 className="mb-4 font-semibold">الظهور والتسجيل والتفاعل</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="الظهور"><select name="visibility" defaultValue={club?.visibility ?? "public"} className="input">{Object.entries(VISIBILITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <div className="space-y-2 pt-6">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="registrationOpen" defaultChecked={club?.registrationOpen ?? true} className="size-4 accent-brand-600" />التسجيل مفتوح</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allowMemberPosts" defaultChecked={s?.allowMemberPosts ?? true} className="size-4 accent-brand-600" />السماح للأعضاء بالنشر</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="moderatePosts" defaultChecked={s?.moderatePosts ?? false} className="size-4 accent-brand-600" />مراجعة المشاركات قبل نشرها</label>
          </div>
        </div>
      </section>
      <Submit className="btn-primary px-8">{club ? "حفظ التغييرات" : "إنشاء النادي"}</Submit>
    </ActionForm>
  );
}
