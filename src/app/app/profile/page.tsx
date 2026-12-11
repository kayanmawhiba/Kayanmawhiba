import { and, asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, Field, PageHeader, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { updateProfile, requestData } from "@/app/actions/member";
import { changePasswordAction } from "@/app/actions/auth";
import { DATA_REQ_STATUS, DATA_REQ_TYPE, GENDER } from "@/lib/labels";
import { ageFrom, fmtDate } from "@/lib/utils";

export const metadata = { title: "ملفي الشخصي" };

export default async function ProfilePage() {
  const user = await requireUser();
  const p = user.profile;
  const [interests, mine, guardians, requests] = await Promise.all([
    db.select().from(schema.interests).where(eq(schema.interests.active, true)).orderBy(asc(schema.interests.sortOrder)),
    db.select().from(schema.memberInterests).where(and(eq(schema.memberInterests.userId, user.id), eq(schema.memberInterests.kind, "interest"))),
    db.select().from(schema.guardians).where(eq(schema.guardians.memberUserId, user.id)),
    db.select().from(schema.dataRequests).where(eq(schema.dataRequests.userId, user.id)).orderBy(desc(schema.dataRequests.createdAt)),
  ]);
  const mineIds = new Set(mine.map((m) => m.interestId));
  return (
    <div className="space-y-6">
      <PageHeader title="ملفي الشخصي" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="البيانات الشخصية" className="lg:col-span-2">
          <ActionForm action={updateProfile} className="space-y-4">
            <div className="flex items-center gap-4"><Avatar name={user.fullName} src={user.avatarUrl} size={72} />
              <label className="btn-outline btn-sm cursor-pointer">تغيير الصورة<input type="file" name="avatar" accept="image/png,image/jpeg,image/webp" className="sr-only" /></label></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="الاسم الكامل"><input name="fullName" required defaultValue={user.fullName} className="input" /></Field>
              <Field label="رقم الجوال"><input name="phone" defaultValue={user.phone ?? ""} dir="ltr" className="input" /></Field>
              <Field label="البريد الإلكتروني" hint="لتغيير البريد تواصل مع الإدارة"><input value={user.email} disabled dir="ltr" className="input" /></Field>
              <Field label="المدينة"><input name="city" defaultValue={p?.city ?? ""} className="input" /></Field>
              {p?.birthDate ? <Field label="تاريخ الميلاد"><input value={`${fmtDate(p.birthDate)} (${ageFrom(p.birthDate)} سنة)`} disabled className="input" /></Field>
                : <Field label="تاريخ الميلاد"><input type="date" name="birthDate" className="input" /></Field>}
              {p?.gender ? <Field label="الجنس"><input value={GENDER[p.gender]} disabled className="input" /></Field>
                : <Field label="الجنس"><select name="gender" className="input" defaultValue=""><option value="">—</option><option value="male">ذكر</option><option value="female">أنثى</option></select></Field>}
              <Field label="المرحلة الدراسية / المؤهل"><input name="educationLevel" defaultValue={p?.educationLevel ?? ""} className="input" /></Field>
            </div>
            <Field label="نبذة عني"><textarea name="bio" rows={2} defaultValue={p?.bio ?? ""} className="input" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="المهارات"><textarea name="skills" rows={2} defaultValue={p?.skills ?? ""} className="input" /></Field>
              <Field label="الهوايات"><textarea name="hobbies" rows={2} defaultValue={p?.hobbies ?? ""} className="input" /></Field>
              <Field label="الخبرات والمشاركات"><textarea name="experience" rows={2} defaultValue={p?.experience ?? ""} className="input" /></Field>
              <Field label="أهدافي"><textarea name="goals" rows={2} defaultValue={p?.goals ?? ""} className="input" /></Field>
            </div>
            <div><span className="label">اهتماماتي</span><div className="flex flex-wrap gap-2">{interests.map((i) => (
              <label key={i.id} className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-sm has-[:checked]:border-teal-brand has-[:checked]:bg-teal-brand has-[:checked]:text-white"><input type="checkbox" name="interests" value={i.id} defaultChecked={mineIds.has(i.id)} className="sr-only" />{i.name}</label>))}</div></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="showInLeaderboard" defaultChecked={p?.showInLeaderboard ?? true} className="accent-brand-600" />إظهار اسمي في لوحة المتصدرين</label>
            <Submit>حفظ التغييرات</Submit>
          </ActionForm>
        </Card>
        <div className="space-y-6">
          <Card title="تغيير كلمة المرور">
            <ActionForm action={changePasswordAction} resetOnSuccess className="space-y-3">
              <input name="current" type="password" required className="input" placeholder="كلمة المرور الحالية" dir="ltr" autoComplete="current-password" />
              <input name="next" type="password" required minLength={8} className="input" placeholder="كلمة المرور الجديدة" dir="ltr" autoComplete="new-password" />
              <Submit className="btn-outline w-full">تحديث</Submit>
            </ActionForm>
          </Card>
          {guardians.length > 0 && <Card title="ولي الأمر">{guardians.map((g) => <div key={g.id} className="text-sm"><div className="font-medium">{g.fullName} {g.relation && `(${g.relation})`}</div><div className="text-muted" dir="ltr">{g.phone}</div>{g.consentGiven && <Badge tone="green" className="mt-1">موافقة مسجلة {fmtDate(g.consentAt)}</Badge>}</div>)}</Card>}
          <Card title="الخصوصية وبياناتي">
            <p className="mb-3 text-xs text-muted">وفق نظام حماية البيانات الشخصية، يحق لك طلب نسخة من بياناتك أو تصحيحها أو حذفها.</p>
            <a href={`/api/v1/privacy/export/${user.id}`} className="btn-outline btn-sm mb-3 w-full">تنزيل نسخة من بياناتي (JSON)</a>
            <ActionForm action={requestData} resetOnSuccess className="space-y-2">
              <select name="type" className="input">{Object.entries(DATA_REQ_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <textarea name="details" rows={2} className="input" placeholder="تفاصيل (اختياري)" />
              <Submit className="btn-outline w-full">إرسال الطلب</Submit>
            </ActionForm>
            {requests.length > 0 && <ul className="mt-3 space-y-1">{requests.map((r) => <li key={r.id} className="flex justify-between text-xs"><span>{DATA_REQ_TYPE[r.type]} · {fmtDate(r.createdAt)}</span><Badge tone={statusTone(r.status)}>{DATA_REQ_STATUS[r.status]}</Badge></li>)}</ul>}
          </Card>
        </div>
      </div>
    </div>
  );
}
