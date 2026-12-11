import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { CalendarDays, MapPin, Video, Clock, User, FileText, Award, Users, Download } from "lucide-react";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { getEventFull, registrationGate, memberScopes, targetsMatch, attendanceRate, targetLabels } from "@/server/services/events";
import { audienceLabel } from "@/server/services/eligibility";
import { Badge, Card, DynIcon, Empty, KV, Progress, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { registerEvent, cancelEventRegistration, submitEvaluation, submitAssignment } from "@/app/actions/member";
import { ATTEND_STATUS, EVENT_STRUCTURE, REG_LEVEL, REG_MODE, REG_STATUS } from "@/lib/labels";
import { fmtDate, fmtDateTime, fmtTime, minutesBetween } from "@/lib/utils";

export default async function EventDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const ev = await getEventFull(id);
  if (!ev) notFound();
  const access = await getAccess(user.id);
  const staff = await access.canOnEvent("events.manage", id);
  const inScope = targetsMatch(ev.targets, await memberScopes(user.id));
  if ((!inScope || ev.status === "draft") && !staff) return <Empty title="هذه الفعالية غير متاحة لك" icon="Lock" action={<Link href="/app/events" className="btn-primary">الفعاليات</Link>} />;
  const [regs, att, evals, subs, cert, gate, rate, targets] = await Promise.all([
    db.select().from(schema.registrations).where(and(eq(schema.registrations.eventId, id), eq(schema.registrations.userId, user.id))),
    ev.components.length ? db.select().from(schema.attendance).where(and(eq(schema.attendance.userId, user.id), inArray(schema.attendance.componentId, ev.components.map((c) => c.id)))) : [],
    db.select().from(schema.evaluations).where(and(eq(schema.evaluations.eventId, id), eq(schema.evaluations.userId, user.id))),
    ev.components.length ? db.select().from(schema.assignmentSubmissions).where(and(eq(schema.assignmentSubmissions.userId, user.id), inArray(schema.assignmentSubmissions.componentId, ev.components.map((c) => c.id)))) : [],
    db.select().from(schema.certificates).where(and(eq(schema.certificates.eventId, id), eq(schema.certificates.userId, user.id))),
    registrationGate(user.id, ev), attendanceRate(user.id, id), targetLabels(ev.targets),
  ]);
  const active = regs.filter((r) => !["cancelled", "rejected"].includes(r.status));
  const wholeReg = active.find((r) => !r.componentId);
  const confirmed = active.some((r) => r.status === "confirmed");
  const canComponentReg = ev.registrationLevel !== "event" && ev.components.length > 1;
  const color = ev.type?.color ?? "#0E7490";
  const isPast = ev.endAt ? ev.endAt < new Date() : false;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl text-white" style={{ background: `linear-gradient(135deg, ${color}, #0B1F3A)` }}>
        {ev.coverUrl && <img src={ev.coverUrl} alt="" className="absolute inset-0 size-full object-cover opacity-30" />}
        <div className="dots absolute inset-0 opacity-40" />
        <div className="relative p-6 md:p-8">
          <div className="flex flex-wrap gap-2">{ev.type && <span className="chip bg-white/15 text-white"><DynIcon name={ev.type.icon} className="size-3" />{ev.type.name}</span>}<span className="chip bg-white/15 text-white">{EVENT_STRUCTURE[ev.structure]}</span>{ev.status !== "published" && <span className="chip bg-accent text-navy-900">{ev.status}</span>}</div>
          <h1 className="mt-3 text-3xl font-bold">{ev.title}</h1>
          {ev.summary && <p className="mt-2 max-w-3xl text-white/80">{ev.summary}</p>}
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/85">
            <span className="flex items-center gap-1.5"><CalendarDays className="size-4" />{fmtDateTime(ev.startAt)}{ev.endAt && ` — ${fmtDate(ev.endAt)}`}</span>
            {ev.location && <span className="flex items-center gap-1.5"><MapPin className="size-4" />{ev.location}</span>}
            {ev.onlineUrl && <span className="flex items-center gap-1.5"><Video className="size-4" />عن بُعد</span>}
            <span className="flex items-center gap-1.5"><Users className="size-4" />{targets.join("، ")}</span>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {ev.description && <Card title="عن الفعالية"><p className="whitespace-pre-line leading-8">{ev.description}</p></Card>}
          <Card title={ev.components.length > 1 ? `مكونات الفعالية (${ev.components.length})` : "تفاصيل الموعد"}>
            <ol className="relative space-y-4 border-r-2 border-line pr-6">
              {ev.components.map((c) => {
                const myC = active.find((r) => r.componentId === c.id);
                const a = att.find((x) => x.componentId === c.id);
                const sub = subs.find((s) => s.componentId === c.id);
                const ev_ = evals.find((x) => x.componentId === c.id);
                const enrolled = confirmed && (wholeReg?.status === "confirmed" || myC?.status === "confirmed");
                const mins = minutesBetween(c.startAt, c.endAt);
                return (
                  <li key={c.id} id={`c-${c.id}`} className="relative">
                    <span className="absolute -right-[33px] top-1 size-4 rounded-full border-4 border-surface" style={{ background: color }} />
                    <div className="rounded-2xl border border-line p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div><div className="flex flex-wrap items-center gap-2">{c.type && <Badge tone="blue">{c.type.name}</Badge>}<h3 className="font-semibold">{c.title}</h3></div>
                          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                            {c.startAt && <span className="flex items-center gap-1"><Clock className="size-3" />{fmtDateTime(c.startAt)}{c.endAt && ` – ${fmtTime(c.endAt)}`}{mins ? ` (${mins} دقيقة)` : ""}</span>}
                            {(c.presenterName) && <span className="flex items-center gap-1"><User className="size-3" />{c.presenterName}</span>}
                            {c.location && <span className="flex items-center gap-1"><MapPin className="size-3" />{c.location}</span>}
                          </div></div>
                        <div className="flex items-center gap-1.5">
                          {a && <Badge tone={statusTone(a.status)}>{ATTEND_STATUS[a.status]}</Badge>}
                          {myC && <Badge tone={statusTone(myC.status)}>{REG_STATUS[myC.status]}</Badge>}
                        </div>
                      </div>
                      {c.description && c.description !== ev.summary && <p className="mt-2 whitespace-pre-line text-sm text-muted">{c.description}</p>}
                      {c.conditions && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">شروط المشاركة: {c.conditions}</p>}
                      {enrolled && c.onlineUrl && <a href={c.onlineUrl} target="_blank" rel="noopener noreferrer" className="btn-teal btn-sm mt-3"><Video className="size-4" />رابط الانضمام</a>}
                      {c.materials.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{c.materials.map((m) => <a key={m.url} href={m.url} target="_blank" rel="noopener noreferrer" className="chip bg-surface-2 text-ink"><Download className="size-3" />{m.title}</a>)}</div>}
                      {canComponentReg && !wholeReg && !myC && gate.ok && (
                        <ActionForm action={registerEvent} className="mt-3"><input type="hidden" name="eventId" value={ev.id} /><input type="hidden" name="componentId" value={c.id} /><Submit className="btn-outline btn-sm">التسجيل في هذا المكون{c.capacity ? ` (${c.capacity} مقعد)` : ""}</Submit></ActionForm>
                      )}
                      {myC && myC.status !== "cancelled" && <ActionForm action={cancelEventRegistration} className="mt-2" confirm="إلغاء التسجيل في هذا المكون؟"><input type="hidden" name="registrationId" value={myC.id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">إلغاء التسجيل</Submit></ActionForm>}
                      {enrolled && c.assignment && (
                        <div className="mt-3 rounded-xl bg-surface-2 p-3">
                          <div className="flex items-center gap-1.5 text-sm font-semibold"><FileText className="size-4" />التكليف</div>
                          <p className="mt-1 whitespace-pre-line text-sm">{c.assignment}</p>
                          {sub ? <p className="mt-2 text-xs text-emerald-600">✓ تم التسليم {sub.grade != null && `— الدرجة: ${sub.grade}`} {sub.feedback && `— ${sub.feedback}`}</p> : (
                            <ActionForm action={submitAssignment} className="mt-2 space-y-2"><input type="hidden" name="componentId" value={c.id} />
                              <textarea name="content" rows={2} className="input" placeholder="نص التسليم أو ملاحظاتك" />
                              <div className="flex flex-wrap gap-2"><input name="url" type="url" dir="ltr" className="input flex-1" placeholder="رابط (اختياري)" /><input type="file" name="file" className="text-xs" /></div>
                              <Submit className="btn-primary btn-sm">تسليم</Submit></ActionForm>
                          )}
                        </div>
                      )}
                      {enrolled && c.evaluationEnabled && ev.components.length > 1 && (a?.status === "present" || a?.status === "late") && !ev_ && (
                        <ActionForm action={submitEvaluation} className="mt-3 flex flex-wrap items-center gap-2"><input type="hidden" name="eventId" value={ev.id} /><input type="hidden" name="componentId" value={c.id} />
                          <span className="text-xs text-muted">قيّم هذا المكون:</span>
                          <select name="rating" required className="input !w-auto !py-1 text-xs"><option value="">—</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}</select>
                          <Submit className="btn-outline btn-sm" pendingText="...">إرسال</Submit></ActionForm>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="التسجيل">
            <KV items={[["طريقة التسجيل", REG_MODE[ev.registrationMode]], ["مستوى التسجيل", REG_LEVEL[ev.registrationLevel]], ["الفئة المؤهلة", audienceLabel({ gender: ev.eligibleGender, minAge: ev.eligibleMinAge, maxAge: ev.eligibleMaxAge })], ["المقاعد", ev.capacity ? String(ev.capacity) : "غير محددة"]]} />
            {ev.eligibilityNotes && <p className="mt-3 text-xs text-muted">{ev.eligibilityNotes}</p>}
            <div className="mt-4">
              {wholeReg ? (
                <div className="space-y-2"><div className="flex items-center gap-2"><span className="text-sm">حالة تسجيلك:</span><Badge tone={statusTone(wholeReg.status)}>{REG_STATUS[wholeReg.status]}</Badge></div>
                  {!isPast && <ActionForm action={cancelEventRegistration} confirm="هل تريد إلغاء تسجيلك في الفعالية؟"><input type="hidden" name="registrationId" value={wholeReg.id} /><Submit className="btn-outline w-full text-red-600">إلغاء التسجيل</Submit></ActionForm>}</div>
              ) : gate.ok && ev.registrationLevel !== "component" ? (
                <ActionForm action={registerEvent}><input type="hidden" name="eventId" value={ev.id} /><Submit className="btn-accent w-full py-3" pendingText="جارٍ التسجيل...">{ev.registrationMode === "approval" ? "طلب التسجيل في الفعالية" : "سجّل الآن"}</Submit></ActionForm>
              ) : gate.ok ? <p className="text-sm text-muted">اختر المكونات التي ترغب بالتسجيل فيها من القائمة.</p>
                : <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">{gate.reason}</p>}
            </div>
          </Card>
          {confirmed && rate && (
            <Card title="حضوري">
              <div className="flex items-baseline justify-between"><span className="text-3xl font-bold tabular-nums text-teal-brand">{rate.rate}%</span><span className="text-xs text-muted">{rate.attended} من {rate.required} مكون</span></div>
              <Progress value={rate.rate} className="mt-2" />
              {ev.certificateEnabled && <p className="mt-2 text-xs text-muted">تُمنح الشهادة عند حضور {ev.certificateMinAttendance}% على الأقل</p>}
            </Card>
          )}
          {cert[0] && <Card title="شهادتك" icon={<Award className="size-4 text-accent" />}><p className="text-sm">{cert[0].title}</p><Link href={`/app/achievements/certificate/${cert[0].id}`} className="btn-accent btn-sm mt-3">عرض وطباعة الشهادة</Link></Card>}
          {confirmed && (rate?.attended ?? 0) > 0 && !evals.find((e) => !e.componentId) && (
            <Card title="قيّم الفعالية">
              <ActionForm action={submitEvaluation} className="space-y-3"><input type="hidden" name="eventId" value={ev.id} />
                <div className="flex flex-row-reverse justify-end gap-1">{[5, 4, 3, 2, 1].map((n) => <label key={n} className="cursor-pointer"><input type="radio" name="rating" value={n} required className="peer sr-only" /><span className="block rounded-lg border border-line px-2.5 py-1 text-sm peer-checked:border-accent peer-checked:bg-accent peer-checked:text-navy-900">{n}★</span></label>)}</div>
                <textarea name="comment" rows={2} className="input" placeholder="ملاحظاتك (اختياري)" /><Submit className="btn-primary btn-sm">إرسال التقييم</Submit></ActionForm>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
