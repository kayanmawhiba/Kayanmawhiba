import { asc } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { getSettings, SETTING_DEFAULTS } from "@/server/services/settings";
import { Badge, Card, Field, PageHeader, Tabs } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { LookupTable } from "@/components/admin/lookup-table";
import { saveSettings, saveAppStatus, deleteAppStatus, saveFormField, deleteFormField, saveHomeSections } from "@/app/actions/admin/config";
import { EVENT_STRUCTURE, FIELD_TYPE } from "@/lib/labels";

export const metadata = { title: "إعدادات النظام" };
const LABELS: Record<string, [string, string?]> = {
  platform_name: ["اسم المنصة"], org_name: ["اسم الجمعية"], tagline: ["الشعار النصي"], contact_email: ["بريد التواصل"],
  footer_text: ["نص التذييل المعتمد", "يمكن استخدام {year} للسنة و{org} لاسم الجمعية"], footer_note: ["سطر إضافي في التذييل (اختياري)", "مثل رقم الترخيص أو الجهة المشرفة"],
  registration_open: ["التسجيل في المنصة مفتوح"], require_diagnostic_after_apply: ["توجيه المتقدم للاختبار التشخيصي بعد التسجيل"],
  min_registration_age: ["الحد الأدنى لعمر التسجيل"], guardian_required_under: ["بيانات وموافقة ولي الأمر مطلوبة لمن هم دون", "سنة"],
  minor_age: ["سن القاصر (لأغراض الحماية)"], minor_posts_require_moderation: ["مراجعة مشاركات القاصرين قبل النشر"],
  leaderboard_enabled: ["تفعيل لوحة المتصدرين"], leaderboard_size: ["عدد المتصدرين المعروضين"], max_upload_mb: ["الحد الأقصى لحجم الملف (ميجابايت)"],
  terms_text: ["نص شروط الاستخدام"], privacy_text: ["نص سياسة الخصوصية"], terms_version: ["إصدار الشروط"],
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "general" } = await searchParams;
  await requirePermission("settings.manage");
  const s = await getSettings();
  const tabs = [{ key: "general", label: "عام", href: "?tab=general" }, { key: "home", label: "الصفحة الرئيسية للعضو", href: "?tab=home" }, { key: "interests", label: "مجالات الاهتمام", href: "?tab=interests" }, { key: "ages", label: "الفئات العمرية", href: "?tab=ages" },
    { key: "eventTypes", label: "أنواع الفعاليات", href: "?tab=eventTypes" }, { key: "compTypes", label: "أنواع المكونات", href: "?tab=compTypes" }, { key: "statuses", label: "حالات الطلبات", href: "?tab=statuses" }, { key: "form", label: "نموذج الانضمام", href: "?tab=form" }];
  return (
    <div>
      <PageHeader title="إعدادات النظام" subtitle="كل المتغيرات التشغيلية قابلة للتعديل دون تدخل المطور" />
      <Tabs active={tab} tabs={tabs} />
      {tab === "general" && (
        <ActionForm action={saveSettings} className="card grid gap-4 p-5 sm:grid-cols-2">
          {(Object.keys(SETTING_DEFAULTS) as (keyof typeof SETTING_DEFAULTS)[]).map((k) => {
            const def = SETTING_DEFAULTS[k]; const [label, suffix] = LABELS[k] ?? [k];
            return (
              <div key={k} className={typeof def === "string" && def.length > 80 ? "sm:col-span-2" : ""}>
                <input type="hidden" name="__keys" value={k} />
                {typeof def === "boolean" ? <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" name={k} defaultChecked={!!s[k]} className="size-4 accent-brand-600" />{label}</label>
                  : typeof def === "number" ? <Field label={label} hint={suffix}><input type="number" name={k} defaultValue={String(s[k])} className="input" /></Field>
                  : def.length > 80 ? <Field label={label}><textarea name={k} rows={4} defaultValue={String(s[k])} className="input" /></Field>
                  : <Field label={label} hint={suffix}><input name={k} defaultValue={String(s[k])} className="input" /></Field>}
              </div>);
          })}
          <div className="sm:col-span-2"><Submit>حفظ الإعدادات</Submit></div>
        </ActionForm>
      )}
      {tab === "home" && (async () => {
        const { homeSections } = await import("@/server/services/structure");
        const { HOME_SECTIONS } = await import("@/lib/home-sections");
        const cur = await homeSections();
        return (
          <Card title="أقسام الصفحة الرئيسية للعضو">
            <p className="mb-4 text-sm text-muted">حدد ترتيب الأقسام وما يظهر منها. منطقة الترحيب ثابتة في الأعلى، وبعض الأقسام تظهر تلقائياً فقط لمن تنطبق عليه (مثل مجموعات الاهتمام لأعضاء المجتمعات التي تتيحها).</p>
            <ActionForm action={saveHomeSections} className="space-y-2">
              {cur.map((c, i) => { const meta = HOME_SECTIONS.find((h) => h.key === c.key)!; return (
                <div key={c.key} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
                  <input type="number" name={`order_${c.key}`} defaultValue={i + 1} min={1} className="input !w-20" aria-label={`ترتيب ${meta.label}`} />
                  <label className="flex flex-1 items-center gap-2 text-sm"><input type="checkbox" name={`on_${c.key}`} defaultChecked={c.enabled} className="size-4 accent-brand-600" /><span><b>{meta.label}</b><span className="block text-xs text-muted">{meta.hint}</span></span></label>
                </div>); })}
              <Submit>حفظ الترتيب</Submit>
            </ActionForm>
          </Card>);
      })()}
      {tab === "interests" && <Card title="مجالات الاهتمام (أبعاد التشخيص والتوصيات)"><LookupTable entity="interests" rows={await db.select().from(schema.interests).orderBy(asc(schema.interests.sortOrder))} cols={[{ key: "name", label: "الاسم" }, { key: "category", label: "التصنيف" }, { key: "icon", label: "أيقونة", dir: "ltr", width: "120px" }, { key: "sortOrder", label: "ترتيب", type: "number", width: "90px" }, { key: "active", label: "نشط", type: "bool", width: "60px" }]} /></Card>}
      {tab === "ages" && <Card title="الفئات العمرية"><LookupTable entity="ageGroups" rows={await db.select().from(schema.ageGroups).orderBy(asc(schema.ageGroups.sortOrder))} cols={[{ key: "name", label: "الاسم" }, { key: "minAge", label: "من عمر", type: "number" }, { key: "maxAge", label: "إلى عمر", type: "number" }, { key: "sortOrder", label: "ترتيب", type: "number" }, { key: "active", label: "نشط", type: "bool" }]} /></Card>}
      {tab === "eventTypes" && <Card title="أنواع الفعاليات"><LookupTable entity="eventTypes" rows={await db.select().from(schema.eventTypes).orderBy(asc(schema.eventTypes.sortOrder))} cols={[{ key: "name", label: "الاسم" }, { key: "icon", label: "أيقونة", dir: "ltr" }, { key: "color", label: "اللون", type: "color" }, { key: "defaultStructure", label: "الطبيعة الافتراضية", type: "select", options: Object.entries(EVENT_STRUCTURE) }, { key: "sortOrder", label: "ترتيب", type: "number" }, { key: "active", label: "نشط", type: "bool" }]} /></Card>}
      {tab === "compTypes" && <Card title="أنواع مكونات الفعاليات"><LookupTable entity="componentTypes" rows={await db.select().from(schema.componentTypes).orderBy(asc(schema.componentTypes.sortOrder))} cols={[{ key: "name", label: "الاسم" }, { key: "icon", label: "أيقونة", dir: "ltr" }, { key: "sortOrder", label: "ترتيب", type: "number" }, { key: "active", label: "نشط", type: "bool" }]} /></Card>}
      {tab === "statuses" && await (async () => {
        const [rows, clubs] = await Promise.all([db.select().from(schema.applicationStatuses).orderBy(asc(schema.applicationStatuses.sortOrder)), db.select().from(schema.clubs).orderBy(asc(schema.clubs.sortOrder))]);
        const form = (r?: (typeof rows)[number]) => (
          <ActionForm action={saveAppStatus} resetOnSuccess={!r} className="grid items-end gap-2 sm:grid-cols-8">
            {r && <input type="hidden" name="existingKey" value={r.key} />}
            {!r && <Field label="المفتاح"><input name="key" dir="ltr" className="input" placeholder="e.g. interview" /></Field>}
            <Field label="الاسم" className={r ? "sm:col-span-2" : ""}><input name="name" required defaultValue={r?.name} className="input" /></Field>
            <Field label="اللون"><input type="color" name="color" defaultValue={r?.color ?? "#64748B"} className="input h-10 !p-1" /></Field>
            <Field label="النتيجة"><select name="outcome" defaultValue={r?.outcome ?? "pending"} className="input"><option value="pending">قيد الإجراء</option><option value="accept">قبول (إنشاء عضوية)</option><option value="reject">رفض</option></select></Field>
            <Field label="جهة القبول الافتراضية" className="sm:col-span-2"><select name="defaultClubId" defaultValue={r?.defaultClubId ?? ""} className="input"><option value="">—</option>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="ترتيب"><input type="number" name="sortOrder" defaultValue={r?.sortOrder ?? 0} className="input" /></Field>
            <div className="flex flex-wrap items-center gap-2 sm:col-span-8">
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked={r?.active ?? true} className="accent-brand-600" />نشطة</label>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="isInitial" defaultChecked={r?.isInitial} className="accent-brand-600" />الحالة الابتدائية للطلب الجديد</label>
              <Submit className="btn-outline btn-sm">{r ? "حفظ" : "إضافة حالة"}</Submit>
            </div>
          </ActionForm>);
        return (
          <div className="space-y-3">
            {rows.map((r) => <div key={r.key} className="card p-4"><div className="mb-2 flex items-center gap-2"><Badge color={r.color}>{r.name}</Badge><code className="text-xs text-muted">{r.key}</code>
              <ActionForm action={deleteAppStatus} inlineMsg confirm="حذف الحالة؟" className="ms-auto"><input type="hidden" name="key" value={r.key} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">حذف</Submit></ActionForm></div>{form(r)}</div>)}
            <Card title="حالة جديدة">{form()}</Card>
          </div>);
      })()}
      {tab === "form" && await (async () => {
        const rows = await db.select().from(schema.formFields).orderBy(asc(schema.formFields.sortOrder));
        const form = (f?: (typeof rows)[number]) => (
          <ActionForm action={saveFormField} resetOnSuccess={!f} className="grid items-end gap-2 sm:grid-cols-6">
            {f && <input type="hidden" name="id" value={f.id} />}
            <Field label="التسمية" className="sm:col-span-2"><input name="label" required defaultValue={f?.label} className="input" /></Field>
            <Field label="النوع"><select name="type" defaultValue={f?.type ?? "text"} disabled={f?.isCore} className="input">{Object.entries(FIELD_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="القسم (خطوة)"><input name="section" defaultValue={f?.section ?? "عام"} className="input" /></Field>
            <Field label="ترتيب"><input type="number" name="sortOrder" defaultValue={f?.sortOrder ?? 100} className="input" /></Field>
            {!f && <Field label="مفتاح (اختياري)"><input name="key" dir="ltr" className="input" /></Field>}
            <Field label="الخيارات (سطر لكل خيار)" className="sm:col-span-3"><textarea name="options" rows={2} defaultValue={f?.options.join("\n")} className="input" /></Field>
            <Field label="نص مساعد" className="sm:col-span-2"><input name="helpText" defaultValue={f?.helpText ?? ""} className="input" /></Field>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="required" defaultChecked={f?.required} className="accent-brand-600" />إلزامي</label>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked={f?.active ?? true} className="accent-brand-600" />ظاهر</label>
              <Submit className="btn-outline btn-sm">{f ? "حفظ" : "إضافة"}</Submit>
            </div>
          </ActionForm>);
        return (
          <div className="space-y-3">
            <p className="text-sm text-muted">الحقول «الأساسية» مرتبطة بالملف الشخصي: يمكن تعديل تسميتها وترتيبها وإخفاؤها (عدا الاسم والبريد والميلاد والجنس). الحقول المضافة تُحفظ ضمن إجابات الطلب.</p>
            {rows.map((f) => <div key={f.id} className="card p-4"><div className="mb-2 flex items-center gap-2"><span className="font-medium">{f.label}</span>{f.isCore ? <Badge tone="blue">أساسي</Badge> : <Badge tone="teal">مخصص</Badge>}{!f.active && <Badge tone="slate">مخفي</Badge>}<code className="text-xs text-muted">{f.key}</code>
              {!f.isCore && <ActionForm action={deleteFormField} inlineMsg confirm="حذف الحقل؟" className="ms-auto"><input type="hidden" name="id" value={f.id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">حذف</Submit></ActionForm>}</div>{form(f)}</div>)}
            <Card title="إضافة حقل جديد">{form()}</Card>
          </div>);
      })()}
    </div>
  );
}
