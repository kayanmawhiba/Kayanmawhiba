import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { getEventFull, eventStats, componentRoster, attendanceRate, targetLabels, type EventFull } from "@/server/services/events";
import { scopedLists } from "@/server/services/scope-lists";
import { audienceLabel } from "@/server/services/eligibility";
import { Badge, Card, Empty, Field, KV, PageHeader, Stat, Tabs, TableWrap, statusTone } from "@/components/ui";
import { ActionForm, Submit, ListEditor, CheckAll } from "@/components/client";
import { EventForm } from "@/components/admin/event-form";
import { setEventStatus, deleteEvent, saveComponent, deleteComponent, decideRegistrations, addRegistrant, saveAttendance, issueCertificatesAction, gradeSubmission, notifyRegistrants } from "@/app/actions/admin/events";
import { ATTEND_STATUS, EVENT_STATUS, EVENT_STRUCTURE, REG_LEVEL, REG_MODE, REG_STATUS } from "@/lib/labels";
import { fmtDateTime, minutesBetween, toLocalInput } from "@/lib/utils";

type Comp = EventFull["components"][number];

function ComponentForm({ eventId, c, types }: { eventId: string; c?: Comp; types: { id: string; name: string }[] }) {
  return (
    <ActionForm action={saveComponent} resetOnSuccess={!c} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="eventId" value={eventId} />{c && <input type="hidden" name="id" value={c.id} />}
      <Field label="العنوان *"><input name="title" required defaultValue={c?.title} className="input" /></Field>
      <Field label="نوع المكون"><select name="typeId" defaultValue={c?.typeId ?? ""} className="input"><option value="">—</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
      <Field label="الوصف" className="sm:col-span-2"><textarea name="description" rows={2} defaultValue={c?.description ?? ""} className="input" /></Field>
      <Field label="المسؤول / المدرب / المتحدث"><input name="presenterName" defaultValue={c?.presenterName ?? ""} className="input" /></Field>
      <Field label="الترتيب"><input type="number" name="sortOrder" defaultValue={c?.sortOrder ?? 0} className="input" /></Field>
      <Field label="البداية"><input type="datetime-local" name="startAt" defaultValue={toLocalInput(c?.startAt)} className="input" /></Field>
      <Field label="النهاية" hint="أو حدد المدة بالدقائق"><input type="datetime-local" name="endAt" defaultValue={toLocalInput(c?.endAt)} className="input" /></Field>
      <Field label="المدة (دقيقة)"><input type="number" name="duration" min={1} defaultValue={minutesBetween(c?.startAt, c?.endAt) ?? ""} className="input" /></Field>
      <Field label="الحد الأقصى للمشاركين"><input type="number" name="capacity" min={1} defaultValue={c?.capacity ?? ""} className="input" /></Field>
      <Field label="المكان"><input name="location" defaultValue={c?.location ?? ""} className="input" /></Field>
      <Field label="رابط الاجتماع الافتراضي"><input name="onlineUrl" type="url" dir="ltr" defaultValue={c?.onlineUrl ?? ""} className="input" /></Field>
      <Field label="شروط المشاركة" className="sm:col-span-2"><input name="conditions" defaultValue={c?.conditions ?? ""} className="input" /></Field>
      <Field label="التكليف (اختياري)" className="sm:col-span-2"><textarea name="assignment" rows={2} defaultValue={c?.assignment ?? ""} className="input" /></Field>
      <div className="sm:col-span-2"><span className="label">المواد المرفقة</span><ListEditor name="materials" initial={c?.materials ?? []} fields={[{ key: "title", label: "العنوان" }, { key: "url", label: "https://", type: "url" }]} />
        <label className="mt-2 block text-xs text-muted">أو ارفع ملفاً<input type="file" name="materialFile" className="mt-1 block text-xs" /></label></div>
      <div className="flex flex-wrap gap-4 sm:col-span-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="attendanceRequired" defaultChecked={c?.attendanceRequired ?? true} className="accent-brand-600" />يُحتسب في متطلبات الحضور</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="evaluationEnabled" defaultChecked={c?.evaluationEnabled ?? true} className="accent-brand-600" />تفعيل التقييم</label>
      </div>
      <div className="sm:col-span-2"><Submit className="btn-primary btn-sm">{c ? "حفظ المكون" : "إضافة المكون"}</Submit></div>
    </ActionForm>
  );
}

export default async function EventAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; comp?: string; rs?: string }> }) {
  const { id } = await params; const sp = await searchParams; const tab = sp.tab ?? "overview";
  const { access } = await requirePermission("events.attendance");
  if (!(await access.canOnEvent("events.attendance", id))) notFound();
  const ev = await getEventFull(id);
  if (!ev) notFound();
  const canManage = await access.canOnEvent("events.manage", id);
  const [stats, targets, compTypes] = await Promise.all([eventStats(id), targetLabels(ev.targets), db.select().from(schema.componentTypes).where(eq(schema.componentTypes.active, true)).orderBy(asc(schema.componentTypes.sortOrder))]);
  const tabs = [{ key: "overview", label: "نظرة عامة", href: "?tab=overview" }, ...(canManage ? [{ key: "edit", label: "الإعدادات", href: "?tab=edit" }] : []),
    { key: "components", label: "المكونات", href: "?tab=components", count: ev.components.length }, { key: "registrations", label: "التسجيلات", href: "?tab=registrations", count: (stats.confirmed ?? 0) + (stats.pending ?? 0) + (stats.waitlisted ?? 0) },
    { key: "attendance", label: "الحضور", href: "?tab=attendance" }, { key: "outcomes", label: "التقييم والشهادات", href: "?tab=outcomes" }];

  return (
    <div>
      <PageHeader back={{ href: "/admin/events", label: "الفعاليات" }} title={ev.title}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge tone={statusTone(ev.status)}>{EVENT_STATUS[ev.status]}</Badge>{ev.type && <Badge color={ev.type.color}>{ev.type.name}</Badge>}<span>{EVENT_STRUCTURE[ev.structure]} · {fmtDateTime(ev.startAt)}</span></span>}
        actions={<Link href={`/app/events/${id}`} className="btn-outline">معاينة كعضو</Link>} />
      <Tabs active={tab} tabs={tabs} />

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="مؤكد" value={stats.confirmed ?? 0} icon="UserCheck" tone="green" hint={ev.capacity ? `من ${ev.capacity} مقعد` : undefined} />
            <Stat label="بانتظار الموافقة" value={stats.pending ?? 0} icon="Hourglass" tone="amber" />
            <Stat label="قائمة الانتظار" value={stats.waitlisted ?? 0} icon="ListOrdered" tone="violet" />
            <Stat label="المكونات" value={ev.components.length} icon="Layers" tone="blue" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="ملخص"><KV items={[["النطاق", targets.join("، ")], ["الأهلية", audienceLabel({ gender: ev.eligibleGender, minAge: ev.eligibleMinAge, maxAge: ev.eligibleMaxAge })], ["التسجيل", `${REG_MODE[ev.registrationMode]} · ${REG_LEVEL[ev.registrationLevel]}`], ["الشهادة", ev.certificateEnabled ? `حضور ${ev.certificateMinAttendance}% فأكثر` : "غير مفعلة"], ["المكان", ev.location ?? (ev.onlineUrl ? "عن بُعد" : null)], ["النهاية", fmtDateTime(ev.endAt)]]} /></Card>
            {canManage && (
              <Card title="دورة حياة الفعالية">
                <div className="flex flex-wrap gap-2">
                  {ev.status !== "published" && <ActionForm action={setEventStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="published" /><input type="hidden" name="notifyTargets" value="on" /><Submit className="btn-teal">نشر وإشعار المستهدفين</Submit></ActionForm>}
                  {ev.status === "published" && <ActionForm action={setEventStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="closed" /><Submit className="btn-outline">إغلاق الفعالية</Submit></ActionForm>}
                  {ev.status !== "draft" && ev.status !== "cancelled" && <ActionForm action={setEventStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="draft" /><Submit className="btn-outline">إعادة لمسودة</Submit></ActionForm>}
                  {ev.status !== "cancelled" && <ActionForm action={setEventStatus} confirm="إلغاء الفعالية وإشعار المسجلين؟"><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="cancelled" /><Submit className="btn-outline text-red-600">إلغاء</Submit></ActionForm>}
                  {ev.status !== "archived" && <ActionForm action={setEventStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="archived" /><Submit className="btn-ghost">أرشفة</Submit></ActionForm>}
                </div>
                <ActionForm action={deleteEvent} confirm="حذف الفعالية نهائياً؟" className="mt-4 border-t border-line pt-4"><input type="hidden" name="id" value={id} /><Submit className="btn-ghost btn-sm text-red-600">حذف الفعالية (بدون تسجيلات فقط)</Submit></ActionForm>
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === "edit" && canManage && await (async () => {
        const [lists, types] = await Promise.all([scopedLists(access, "events.manage"), db.select().from(schema.eventTypes).orderBy(schema.eventTypes.sortOrder)]);
        // الإبقاء على النطاقات الحالية ظاهرة حتى لو كانت خارج قائمة المستخدم
        return <div className="max-w-4xl"><EventForm ev={ev} types={types} clubs={lists.clubs} specs={lists.specs} groups={lists.groups} canAll={access.isPlatform("events.manage")} /></div>;
      })()}

      {tab === "components" && (
        <div className="space-y-4">
          {ev.components.map((c, i) => (
            <details key={c.id} className="card group" open={ev.components.length === 1}>
              <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                <span className="grid size-8 place-items-center rounded-full bg-navy-900 text-sm font-bold text-white dark:bg-brand-600">{i + 1}</span>
                <div className="flex-1"><div className="font-semibold">{c.title}</div><div className="text-xs text-muted">{c.type?.name ?? "مكون"} · {fmtDateTime(c.startAt)} {c.presenterName && `· ${c.presenterName}`} {c.capacity && `· ${c.capacity} مقعد`}</div></div>
                {c.assignment && <Badge tone="violet">تكليف</Badge>}{c.materials.length > 0 && <Badge tone="blue">{c.materials.length} مواد</Badge>}
              </summary>
              {canManage && <div className="border-t border-line p-4"><ComponentForm eventId={id} c={c} types={compTypes} />
                {ev.components.length > 1 && <ActionForm action={deleteComponent} confirm="حذف المكون؟" className="mt-3"><input type="hidden" name="eventId" value={id} /><input type="hidden" name="id" value={c.id} /><Submit className="btn-ghost btn-sm text-red-600">حذف المكون</Submit></ActionForm>}</div>}
            </details>
          ))}
          {canManage && <Card title="إضافة مكون جديد"><p className="mb-3 text-xs text-muted">مثال: لقاءات البرنامج التدريبي، أو محاضرات وورش الملتقى. لكل مكون إعداداته المستقلة.</p><ComponentForm eventId={id} types={compTypes} /></Card>}
        </div>
      )}

      {tab === "registrations" && await (async () => {
        const regs = await db.select({ r: schema.registrations, u: schema.users, c: schema.eventComponents.title }).from(schema.registrations).innerJoin(schema.users, eq(schema.users.id, schema.registrations.userId)).leftJoin(schema.eventComponents, eq(schema.eventComponents.id, schema.registrations.componentId))
          .where(and(eq(schema.registrations.eventId, id), sp.rs ? eq(schema.registrations.status, sp.rs) : undefined)).orderBy(asc(schema.registrations.createdAt));
        return (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="mb-3 flex flex-wrap gap-2">{[["", "الكل"], ...Object.entries(REG_STATUS)].map(([k, v]) => <Link key={k} href={`?tab=registrations${k ? `&rs=${k}` : ""}`} className={`chip px-3 py-1 ${(sp.rs ?? "") === k ? "bg-navy-900 text-white" : "bg-surface border border-line"}`}>{v}{k && ` (${stats[k] ?? 0})`}</Link>)}</div>
              {regs.length === 0 ? <Empty title="لا توجد تسجيلات" icon="Ticket" /> : (
                <ActionForm action={decideRegistrations}>
                  <input type="hidden" name="eventId" value={id} />
                  <div className="mb-2 flex flex-wrap gap-2"><CheckAll target="regs" /><Submit className="btn-teal btn-sm" name="decision" value="confirmed">موافقة / تأكيد</Submit><Submit className="btn-outline btn-sm" name="decision" value="rejected">رفض</Submit><Submit className="btn-ghost btn-sm text-red-600" name="decision" value="cancelled">إلغاء</Submit></div>
                  <TableWrap><table className="table"><thead><tr><th></th><th>المشارك</th><th>التسجيل في</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>
                    {regs.map(({ r, u, c }) => <tr key={r.id}><td><input type="checkbox" name="regIds" value={r.id} data-group="regs" className="accent-brand-600" /></td><td><Link href={`/admin/members/${u.id}`} className="text-brand-600">{u.fullName}</Link></td><td className="text-xs">{c ?? "الفعالية كاملة"}</td><td className="text-xs">{fmtDateTime(r.createdAt)}</td><td><Badge tone={statusTone(r.status)}>{REG_STATUS[r.status]}</Badge></td></tr>)}
                  </tbody></table></TableWrap>
                </ActionForm>
              )}
            </div>
            <div className="space-y-6">
              <Card title="إضافة مشارك يدوياً"><ActionForm action={addRegistrant} resetOnSuccess className="space-y-2"><input type="hidden" name="eventId" value={id} /><input name="email" type="email" required dir="ltr" className="input" placeholder="بريد العضو" />
                {ev.components.length > 1 && <select name="componentId" className="input"><option value="">الفعالية كاملة</option>{ev.components.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>}<Submit className="btn-primary w-full">إضافة</Submit></ActionForm></Card>
              <Card title="إشعار المسجلين"><ActionForm action={notifyRegistrants} resetOnSuccess className="space-y-2"><input type="hidden" name="eventId" value={id} /><input name="title" required className="input" placeholder="عنوان الإشعار" /><textarea name="body" rows={2} className="input" placeholder="التفاصيل" />
                <div className="flex flex-wrap gap-3 text-xs">{["confirmed", "pending", "waitlisted"].map((s) => <label key={s} className="flex items-center gap-1"><input type="checkbox" name="statuses" value={s} defaultChecked={s === "confirmed"} className="accent-brand-600" />{REG_STATUS[s]}</label>)}</div><Submit className="btn-outline w-full">إرسال</Submit></ActionForm></Card>
            </div>
          </div>
        );
      })()}

      {tab === "attendance" && await (async () => {
        const comp = ev.components.find((c) => c.id === sp.comp) ?? ev.components[0];
        if (!comp) return <Empty title="لا توجد مكونات" />;
        const roster = await componentRoster(id, comp.id);
        const att = roster.length ? await db.select().from(schema.attendance).where(and(eq(schema.attendance.componentId, comp.id), inArray(schema.attendance.userId, roster.map((r) => r.userId)))) : [];
        return (
          <div>
            {ev.components.length > 1 && <div className="mb-4 flex flex-wrap gap-2">{ev.components.map((c) => <Link key={c.id} href={`?tab=attendance&comp=${c.id}`} className={`chip px-3 py-1.5 ${c.id === comp.id ? "bg-navy-900 text-white" : "bg-surface border border-line"}`}>{c.title}</Link>)}</div>}
            <Card title={`تسجيل الحضور: ${comp.title}`} actions={<span className="text-xs text-muted">{att.filter((a) => a.status === "present" || a.status === "late").length} حاضر من {roster.length}</span>}>
              {roster.length === 0 ? <p className="text-sm text-muted">لا يوجد مسجلون مؤكدون في هذا المكون.</p> : (
                <ActionForm action={saveAttendance} className="space-y-3"><input type="hidden" name="eventId" value={id} /><input type="hidden" name="componentId" value={comp.id} />
                  <div className="divide-y divide-line">{roster.map((r) => { const cur = att.find((a) => a.userId === r.userId)?.status; return (
                    <div key={r.userId} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><span className="text-sm font-medium">{r.name}</span>
                      <div className="flex gap-1">{Object.entries(ATTEND_STATUS).map(([k, v]) => <label key={k} className="cursor-pointer"><input type="radio" name={`att_${r.userId}`} value={k} defaultChecked={cur === k} className="peer sr-only" /><span className="block rounded-lg border border-line px-2.5 py-1 text-xs peer-checked:border-brand-500 peer-checked:bg-brand-600 peer-checked:text-white">{v}</span></label>)}</div></div>); })}</div>
                  <Submit>حفظ الحضور</Submit>
                </ActionForm>
              )}
            </Card>
          </div>
        );
      })()}

      {tab === "outcomes" && await (async () => {
        const [certs, evals, subs, confirmedUsers] = await Promise.all([
          db.select({ c: schema.certificates, name: schema.users.fullName }).from(schema.certificates).innerJoin(schema.users, eq(schema.users.id, schema.certificates.userId)).where(eq(schema.certificates.eventId, id)).orderBy(desc(schema.certificates.issuedAt)),
          db.select({ componentId: schema.evaluations.componentId, avg: sql<number>`round(avg(${schema.evaluations.rating})::numeric, 1)::float`, n: sql<number>`count(*)::int` }).from(schema.evaluations).where(eq(schema.evaluations.eventId, id)).groupBy(schema.evaluations.componentId),
          db.select({ s: schema.assignmentSubmissions, name: schema.users.fullName, comp: schema.eventComponents.title }).from(schema.assignmentSubmissions).innerJoin(schema.eventComponents, eq(schema.eventComponents.id, schema.assignmentSubmissions.componentId)).innerJoin(schema.users, eq(schema.users.id, schema.assignmentSubmissions.userId)).where(eq(schema.eventComponents.eventId, id)),
          db.selectDistinct({ id: schema.users.id, name: schema.users.fullName }).from(schema.registrations).innerJoin(schema.users, eq(schema.users.id, schema.registrations.userId)).where(and(eq(schema.registrations.eventId, id), eq(schema.registrations.status, "confirmed"))),
        ]);
        const rates = await Promise.all(confirmedUsers.map(async (u) => ({ ...u, r: await attendanceRate(u.id, id) })));
        const comments = await db.select({ e: schema.evaluations, name: schema.users.fullName }).from(schema.evaluations).innerJoin(schema.users, eq(schema.users.id, schema.evaluations.userId)).where(and(eq(schema.evaluations.eventId, id), sql`${schema.evaluations.comment} is not null`)).limit(20);
        return (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="نسب الحضور والشهادات" actions={canManage && ev.certificateEnabled && <ActionForm action={issueCertificatesAction}><input type="hidden" name="eventId" value={id} /><Submit className="btn-accent btn-sm">إصدار الشهادات للمستحقين</Submit></ActionForm>}>
              {!ev.certificateEnabled && <p className="mb-3 text-xs text-muted">الشهادات غير مفعلة لهذه الفعالية (فعّلها من الإعدادات).</p>}
              {rates.length === 0 ? <p className="text-sm text-muted">لا يوجد مسجلون مؤكدون</p> : <ul className="divide-y divide-line">{rates.map((u) => { const cert = certs.find((c) => c.c.userId === u.id); return (
                <li key={u.id} className="flex items-center justify-between py-2 text-sm"><span>{u.name}</span><span className="flex items-center gap-2"><span className={`tabular-nums ${u.r && u.r.rate >= ev.certificateMinAttendance ? "text-emerald-600" : "text-muted"}`}>{u.r ? `${u.r.rate}% (${u.r.attended}/${u.r.required})` : "—"}</span>{cert && <Link href={`/app/achievements/certificate/${cert.c.id}`}><Badge tone="amber">شهادة</Badge></Link>}</span></li>); })}</ul>}
            </Card>
            <Card title="تقييمات المشاركين">
              {evals.length === 0 ? <p className="text-sm text-muted">لا توجد تقييمات بعد</p> : <ul className="space-y-2">{evals.map((e) => <li key={e.componentId ?? "all"} className="flex justify-between text-sm"><span>{e.componentId ? ev.components.find((c) => c.id === e.componentId)?.title : "الفعالية ككل"}</span><span className="font-semibold">{e.avg} ★ <span className="text-xs text-muted">({e.n})</span></span></li>)}</ul>}
              {comments.length > 0 && <ul className="mt-4 space-y-2 border-t border-line pt-3">{comments.map(({ e, name }) => <li key={e.id} className="text-sm"><span className="font-medium">{name}:</span> {e.comment}</li>)}</ul>}
            </Card>
            <Card title="تسليمات التكليفات" className="lg:col-span-2">
              {subs.length === 0 ? <p className="text-sm text-muted">لا توجد تسليمات</p> : <div className="space-y-3">{subs.map(({ s, name, comp }) => (
                <div key={s.id} className="rounded-xl border border-line p-3"><div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-medium">{name} — {comp}</span><span className="text-xs text-muted">{fmtDateTime(s.createdAt)}</span></div>
                  {s.content && <p className="mt-1 whitespace-pre-line text-sm">{s.content}</p>}{s.url && <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-600">المرفق / الرابط</a>}
                  <ActionForm action={gradeSubmission} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="eventId" value={id} /><input type="hidden" name="id" value={s.id} /><input name="grade" type="number" defaultValue={s.grade ?? ""} className="input w-24" placeholder="الدرجة" /><input name="feedback" defaultValue={s.feedback ?? ""} className="input flex-1" placeholder="تغذية راجعة" /><Submit className="btn-outline btn-sm">حفظ</Submit></ActionForm></div>))}</div>}
            </Card>
          </div>
        );
      })()}
    </div>
  );
}
