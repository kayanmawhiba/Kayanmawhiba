import type { InferSelectModel } from "drizzle-orm";
import type { groups } from "@/server/db/schema";
import { ActionForm, Submit } from "@/components/client";
import { Field } from "@/components/ui";
import { saveGroup } from "@/app/actions/admin/structure";

export function GroupForm({ group, specs, clubs, selSpecs, selClubs, users }: {
  group?: InferSelectModel<typeof groups>; specs: { id: string; name: string }[]; clubs: { id: string; name: string }[]; selSpecs: string[]; selClubs: string[]; users: { id: string; fullName: string }[];
}) {
  return (
    <ActionForm action={saveGroup} className="card space-y-4 p-5">
      {group && <input type="hidden" name="id" value={group.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="اسم المجموعة *"><input name="name" required defaultValue={group?.name} className="input" /></Field>
        <Field label="قائد المجموعة" hint="يمكن أن يكون عضواً أو مشرفاً؛ يُمنح دور «قائد المجموعة»"><select name="leaderUserId" defaultValue={group?.leaderUserId ?? ""} className="input"><option value="">—</option>{users.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select></Field>
        <Field label="الوصف" className="sm:col-span-2"><textarea name="description" rows={2} defaultValue={group?.description ?? ""} className="input" /></Field>
        <Field label="أهداف المجموعة" className="sm:col-span-2"><textarea name="goals" rows={2} defaultValue={group?.goals ?? ""} className="input" /></Field>
      </div>
      <div><span className="label">المجالات التابعة لها (اختر أكثر من مجال لمجموعة مشتركة)</span><div className="flex flex-wrap gap-2">{specs.map((s) => (
        <label key={s.id} className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-600 has-[:checked]:text-white"><input type="checkbox" name="specIds" value={s.id} defaultChecked={selSpecs.includes(s.id)} className="sr-only" />{s.name}</label>))}</div></div>
      <div><span className="label">أو أندية كاملة (مجموعة على مستوى النادي أو بين أندية)</span><div className="flex flex-wrap gap-2">{clubs.map((s) => (
        <label key={s.id} className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-violet-500 has-[:checked]:bg-violet-600 has-[:checked]:text-white"><input type="checkbox" name="clubIds" value={s.id} defaultChecked={selClubs.includes(s.id)} className="sr-only" />{s.name}</label>))}</div></div>
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={group?.active ?? true} className="size-4 accent-brand-600" />نشطة</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="discussionEnabled" defaultChecked={group?.discussionEnabled ?? true} className="size-4 accent-brand-600" />تفعيل النقاش</label>
      </div>
      <Submit>{group ? "حفظ" : "إنشاء المجموعة"}</Submit>
    </ActionForm>
  );
}
