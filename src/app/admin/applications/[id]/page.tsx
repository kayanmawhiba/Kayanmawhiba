import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Card, KV, PageHeader, Progress } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { changeApplication, saveResultNotes } from "@/app/actions/admin/people";
import { checkAudience, audienceLabel } from "@/server/services/eligibility";
import { ageFrom, fmtDate, fmtDateTime } from "@/lib/utils";
import { GENDER } from "@/lib/labels";

export default async function ApplicationDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access } = await requirePermission("applications.view");
  const [row] = await db.select({ a: schema.membershipApplications, u: schema.users, p: schema.memberProfiles, s: schema.applicationStatuses })
    .from(schema.membershipApplications).innerJoin(schema.users, eq(schema.users.id, schema.membershipApplications.userId))
    .leftJoin(schema.memberProfiles, eq(schema.memberProfiles.userId, schema.users.id))
    .innerJoin(schema.applicationStatuses, eq(schema.applicationStatuses.key, schema.membershipApplications.statusKey))
    .where(eq(schema.membershipApplications.id, id));
  if (!row) notFound();
  const { a, u, p, s } = row;
  const scopeClub = a.requestedClubId ?? a.targetClubId;
  if (!access.isPlatform("applications.view") && !(scopeClub && access.can("applications.view", { clubId: scopeClub }))) notFound();
  const [statuses, clubs, guardians, history, fields, interests, results, memberships] = await Promise.all([
    db.select().from(schema.applicationStatuses).where(eq(schema.applicationStatuses.active, true)).orderBy(asc(schema.applicationStatuses.sortOrder)),
    db.select().from(schema.clubs).where(eq(schema.clubs.active, true)).orderBy(asc(schema.clubs.sortOrder)),
    db.select().from(schema.guardians).where(eq(schema.guardians.memberUserId, u.id)),
    db.select({ h: schema.applicationHistory, actor: schema.users.fullName }).from(schema.applicationHistory).leftJoin(schema.users, eq(schema.users.id, schema.applicationHistory.actorId)).where(eq(schema.applicationHistory.applicationId, id)).orderBy(desc(schema.applicationHistory.createdAt)),
    db.select().from(schema.formFields).where(eq(schema.formFields.formKey, "application")).orderBy(asc(schema.formFields.sortOrder)),
    db.select().from(schema.interests),
    db.select({ r: schema.diagnosticResults, t: schema.diagnosticTests.title }).from(schema.diagnosticResults).innerJoin(schema.diagnosticTests, eq(schema.diagnosticTests.id, schema.diagnosticResults.testId)).where(eq(schema.diagnosticResults.userId, u.id)).orderBy(desc(schema.diagnosticResults.completedAt)),
    db.select({ m: schema.memberships, name: schema.clubs.name }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId)).where(eq(schema.memberships.userId, u.id)),
  ]);
  const iname = (ids: unknown) => Array.isArray(ids) ? ids.map((x) => interests.find((i) => i.id === x)?.name).filter(Boolean).join("، ") : "";
  const canReview = access.isPlatform("applications.review") || (scopeClub ? access.can("applications.review", { clubId: scopeClub }) : false);
  const reviewClubs = access.isPlatform("applications.review") ? clubs : clubs.filter((c) => access.can("applications.review", { clubId: c.id }));
  const sname = (k: string | null) => statuses.find((x) => x.key === k)?.name ?? k;
  const prof = p ? { gender: p.gender, birthDate: p.birthDate } : null;
  const extra = fields.filter((f) => !f.isCore);

  return (
    <div>
      <PageHeader back={{ href: "/admin/applications", label: "طلبات العضوية" }} title={u.fullName} subtitle={<span className="flex items-center gap-2">الحالة الحالية: <Badge color={s.color}>{s.name}</Badge> · قُدّم {fmtDateTime(a.createdAt)}</span>}
        actions={<Link href={`/admin/members/${u.id}`} className="btn-outline">ملف العضو</Link>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="بيانات المتقدم">
            <KV items={[["البريد", u.email], ["الجوال", u.phone], ["العمر", p?.birthDate ? `${ageFrom(p.birthDate)} سنة (${fmtDate(p.birthDate)})` : null], ["الجنس", p?.gender ? GENDER[p.gender] : null], ["المدينة", p?.city], ["المرحلة / المؤهل", p?.educationLevel],
              ["الاهتمامات", iname(a.answers.interests)], ["يرغب في استكشاف", iname(a.answers.explore_interests)], ["الهوايات", p?.hobbies], ["المهارات", p?.skills], ["الخبرات والمشاركات", p?.experience], ["الأهداف", p?.goals],
              ...extra.map((f) => [f.label, Array.isArray(a.answers[f.key]) ? (a.answers[f.key] as string[]).join("، ") : a.answers[f.key] === true ? "نعم" : (a.answers[f.key] as string) ?? null] as [string, string | null])]} />
          </Card>
          {guardians.length > 0 && <Card title="ولي الأمر">{guardians.map((g) => <KV key={g.id} items={[["الاسم", g.fullName], ["الصلة", g.relation], ["الجوال", g.phone], ["البريد", g.email], ["الموافقة", g.consentGiven ? `مسجلة ${fmtDateTime(g.consentAt)}` : "غير مسجلة"]]} />)}</Card>}
          <Card title="الملف التشخيصي">
            {results.length === 0 ? <p className="text-sm text-muted">لم يُكمل المتقدم الاختبار التشخيصي بعد.</p> : results.slice(0, 1).map(({ r, t }) => {
              const sc = Object.entries(r.scores).map(([k, v]) => ({ name: interests.find((i) => i.id === k)?.name ?? "—", v })).sort((x, y) => y.v - x.v);
              return (
                <div key={r.id} className="space-y-4"><div className="text-xs text-muted">{t} · {fmtDateTime(r.completedAt)}</div>
                  <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{sc.map((x) => <div key={x.name}><div className="flex justify-between text-xs"><span>{x.name}</span><span className="tabular-nums">{x.v}%</span></div><Progress value={x.v} className="h-1.5" /></div>)}</div>
                  <div><div className="mb-1 text-sm font-semibold">التوصيات</div><div className="flex flex-wrap gap-1.5">{r.recommendations.map((x) => <Badge key={x.id} tone={x.type === "club" ? "violet" : "teal"}>{x.name} · {x.score}%</Badge>)}</div></div>
                  <ActionForm action={saveResultNotes} className="space-y-2"><input type="hidden" name="id" value={r.id} /><textarea name="notes" rows={2} defaultValue={r.reviewerNotes ?? ""} className="input" placeholder="ملاحظات المختص (لا تظهر للعضو)" /><Submit className="btn-outline btn-sm">حفظ الملاحظات</Submit></ActionForm>
                </div>);
            })}
          </Card>
        </div>
        <div className="space-y-6">
          {canReview && (
            <Card title="القرار والتوجيه">
              <ActionForm action={changeApplication} className="space-y-3">
                <input type="hidden" name="applicationId" value={a.id} />
                <label className="block"><span className="label">الحالة الجديدة</span><select name="toStatus" required defaultValue={a.statusKey} className="input">{statuses.map((x) => <option key={x.key} value={x.key}>{x.name}{x.outcome === "accept" ? " ✓" : ""}</option>)}</select></label>
                <label className="block"><span className="label">توجيه إلى (للقبول)</span><select name="targetClubId" defaultValue={a.targetClubId ?? ""} className="input"><option value="">الجهة الافتراضية للحالة</option>
                  {reviewClubs.map((c) => { const ok = checkAudience(prof, { gender: c.targetGender, minAge: c.minAge, maxAge: c.maxAge }).ok; return <option key={c.id} value={c.id}>{c.name}{ok ? "" : " (لا يطابق الفئة)"}</option>; })}</select></label>
                <label className="block"><span className="label">سبب القرار / ملاحظة</span><textarea name="reason" rows={3} className="input" placeholder="مطلوب عند الرفض، ويظهر للمتقدم" /></label>
                <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" name="override" className="accent-brand-600" />تجاوز شرط الفئة المستهدفة (استثناء موثق)</label>
                <Submit className="btn-primary w-full">حفظ القرار</Submit>
              </ActionForm>
              <div className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-muted">{clubs.map((c) => <div key={c.id}>{c.name}: {audienceLabel({ gender: c.targetGender, minAge: c.minAge, maxAge: c.maxAge })}</div>)}</div>
            </Card>
          )}
          {memberships.length > 0 && <Card title="العضويات الحالية">{memberships.map((m) => <div key={m.m.id} className="flex justify-between py-1 text-sm"><span>{m.name}</span><Badge tone="green">{m.m.status}</Badge></div>)}</Card>}
          <Card title="سجل الطلب">
            <ol className="relative space-y-3 border-r-2 border-line pr-4">{history.map(({ h, actor }) => (
              <li key={h.id} className="relative text-sm"><span className="absolute -right-[23px] top-1.5 size-2.5 rounded-full bg-brand-500" />
                <div className="font-medium">{h.fromStatus ? `${sname(h.fromStatus)} ← ` : ""}{sname(h.toStatus)}</div>
                <div className="text-xs text-muted">{actor} · {fmtDateTime(h.createdAt)}</div>{h.note && <p className="mt-0.5 text-xs">{h.note}</p>}</li>))}</ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
