import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db, schema } from "../db";
import { notify } from "./notifications";
import { awardPoints } from "./gamification";
import { checkAudience } from "./eligibility";
import { AppError } from "./applications";
import { audit } from "../audit";

export type TargetInput = { targetType: "all" | "club" | "specialization" | "group"; targetId: string | null };
export type ComponentInput = Partial<typeof schema.eventComponents.$inferInsert> & { title: string };

/** نطاقات العضو: الأندية والمجالات والمجموعات النشطة */
export async function memberScopes(userId: string) {
  const [clubs, specs, groups] = await Promise.all([
    db.select({ id: schema.memberships.clubId }).from(schema.memberships).where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.status, "active"))),
    db.select({ id: schema.specializationMembers.specializationId }).from(schema.specializationMembers).where(and(eq(schema.specializationMembers.userId, userId), eq(schema.specializationMembers.status, "active"))),
    db.select({ id: schema.groupMembers.groupId }).from(schema.groupMembers).where(and(eq(schema.groupMembers.userId, userId), eq(schema.groupMembers.status, "active"))),
  ]);
  return { clubIds: clubs.map((x) => x.id), specIds: specs.map((x) => x.id), groupIds: groups.map((x) => x.id) };
}

export function targetsMatch(targets: { targetType: string; targetId: string | null }[], sc: Awaited<ReturnType<typeof memberScopes>>) {
  return targets.some((t) =>
    t.targetType === "all" ||
    (t.targetType === "club" && t.targetId && sc.clubIds.includes(t.targetId)) ||
    (t.targetType === "specialization" && t.targetId && sc.specIds.includes(t.targetId)) ||
    (t.targetType === "group" && t.targetId && sc.groupIds.includes(t.targetId)));
}

/** معرفات الفعاليات المنشورة الموجهة للعضو (نطاق الاستهداف فقط، دون الأهلية) */
export async function eventIdsForMember(userId: string) {
  const sc = await memberScopes(userId);
  const conds = [sql`t.target_type = 'all'`];
  if (sc.clubIds.length) conds.push(sql`(t.target_type = 'club' and t.target_id in ${sc.clubIds})`);
  if (sc.specIds.length) conds.push(sql`(t.target_type = 'specialization' and t.target_id in ${sc.specIds})`);
  if (sc.groupIds.length) conds.push(sql`(t.target_type = 'group' and t.target_id in ${sc.groupIds})`);
  const r = await db.execute<{ event_id: string }>(sql`
    select distinct t.event_id from event_targets t join events e on e.id = t.event_id
    where e.status in ('published','closed') and (${sql.join(conds, sql` or `)})`);
  return r.rows.map((x) => x.event_id);
}

export async function getEventFull(eventId: string) {
  const [event] = await db.select({ event: schema.events, type: schema.eventTypes }).from(schema.events)
    .leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId)).where(eq(schema.events.id, eventId));
  if (!event) return null;
  const [components, targets] = await Promise.all([
    db.select({ c: schema.eventComponents, type: schema.componentTypes }).from(schema.eventComponents)
      .leftJoin(schema.componentTypes, eq(schema.componentTypes.id, schema.eventComponents.typeId))
      .where(eq(schema.eventComponents.eventId, eventId)).orderBy(asc(schema.eventComponents.sortOrder), asc(schema.eventComponents.startAt)),
    db.select().from(schema.eventTargets).where(eq(schema.eventTargets.eventId, eventId)),
  ]);
  return { ...event.event, type: event.type, components: components.map((x) => ({ ...x.c, type: x.type })), targets };
}
export type EventFull = NonNullable<Awaited<ReturnType<typeof getEventFull>>>;

export async function targetLabels(targets: { targetType: string; targetId: string | null }[]) {
  const ids = (type: string) => targets.filter((t) => t.targetType === type && t.targetId).map((t) => t.targetId!);
  const [c, s, g] = await Promise.all([
    ids("club").length ? db.select({ id: schema.clubs.id, name: schema.clubs.name }).from(schema.clubs).where(inArray(schema.clubs.id, ids("club"))) : [],
    ids("specialization").length ? db.select({ id: schema.specializations.id, name: schema.specializations.name }).from(schema.specializations).where(inArray(schema.specializations.id, ids("specialization"))) : [],
    ids("group").length ? db.select({ id: schema.groups.id, name: schema.groups.name }).from(schema.groups).where(inArray(schema.groups.id, ids("group"))) : [],
  ]);
  const name = new Map([...c, ...s, ...g].map((x) => [x.id, x.name]));
  return targets.map((t) => t.targetType === "all" ? "جميع الأعضاء المؤهلين" : name.get(t.targetId!) ?? "—");
}

// ─────────── إنشاء وتعديل ───────────
export async function saveEvent(actorId: string, data: typeof schema.events.$inferInsert & { id?: string }, targets: TargetInput[]) {
  if (!data.title?.trim()) throw new AppError("عنوان الفعالية مطلوب");
  if (!targets.length) throw new AppError("حدد نطاق استهداف واحد على الأقل");
  if (data.startAt && data.endAt && data.endAt < data.startAt) throw new AppError("تاريخ النهاية قبل تاريخ البداية");
  if (data.eligibleMinAge != null && data.eligibleMaxAge != null && data.eligibleMinAge > data.eligibleMaxAge) throw new AppError("العمر الأدنى أكبر من الأعلى");
  return db.transaction(async (tx) => {
    let eventId = data.id;
    if (eventId) {
      const { id: _id, createdBy: _c, ...rest } = data;
      await tx.update(schema.events).set({ ...rest, updatedAt: new Date() }).where(eq(schema.events.id, eventId));
    } else {
      const [ev] = await tx.insert(schema.events).values({ ...data, createdBy: actorId }).returning();
      eventId = ev.id;
      // الفعالية بمكون واحد تحصل على مكون افتراضي يطابقها لتوحيد التسجيل والحضور
      await tx.insert(schema.eventComponents).values({
        eventId, title: data.title, description: data.summary, startAt: data.startAt, endAt: data.endAt,
        location: data.location, onlineUrl: data.onlineUrl, capacity: data.capacity, sortOrder: 0,
      });
    }
    await tx.delete(schema.eventTargets).where(eq(schema.eventTargets.eventId, eventId!));
    const uniq = new Map(targets.map((t) => [`${t.targetType}:${t.targetId ?? ""}`, t]));
    await tx.insert(schema.eventTargets).values([...uniq.values()].map((t) => ({ eventId: eventId!, targetType: t.targetType, targetId: t.targetType === "all" ? null : t.targetId })));
    return eventId!;
  });
}

// ─────────── التسجيل ───────────
async function activeCount(eventId: string, componentId: string | null) {
  const [r] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.registrations).where(and(
    eq(schema.registrations.eventId, eventId),
    componentId ? eq(schema.registrations.componentId, componentId) : sql`${schema.registrations.componentId} is null`,
    inArray(schema.registrations.status, ["confirmed", "pending"])));
  return r?.c ?? 0;
}

export async function registrationGate(userId: string, ev: EventFull) {
  if (ev.status !== "published") return { ok: false, reason: "الفعالية غير متاحة للتسجيل" };
  if (ev.registrationMode === "none") return { ok: false, reason: "لا تتطلب هذه الفعالية تسجيلاً" };
  if (ev.registrationMode === "invite") return { ok: false, reason: "التسجيل بالدعوة فقط" };
  const now = new Date();
  if (ev.registrationOpensAt && now < ev.registrationOpensAt) return { ok: false, reason: "لم يبدأ التسجيل بعد" };
  if (ev.registrationClosesAt && now > ev.registrationClosesAt) return { ok: false, reason: "انتهت فترة التسجيل" };
  const sc = await memberScopes(userId);
  if (!targetsMatch(ev.targets, sc)) return { ok: false, reason: "هذه الفعالية موجهة لنطاق لا تنتمي إليه" };
  const [profile] = await db.select().from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, userId));
  const aud = checkAudience(profile ?? null, { gender: ev.eligibleGender, minAge: ev.eligibleMinAge, maxAge: ev.eligibleMaxAge }, ev.startAt ?? now);
  if (!aud.ok) return { ok: false, reason: aud.reason };
  return { ok: true as const };
}

export async function register(userId: string, eventId: string, componentId: string | null) {
  const ev = await getEventFull(eventId);
  if (!ev) throw new AppError("الفعالية غير موجودة");
  const gate = await registrationGate(userId, ev);
  if (!gate.ok) throw new AppError(gate.reason!);
  if (componentId) {
    if (ev.registrationLevel === "event") throw new AppError("التسجيل متاح للفعالية كاملة فقط");
    if (!ev.components.some((c) => c.id === componentId)) throw new AppError("المكون غير موجود");
  } else if (ev.registrationLevel === "component") throw new AppError("اختر المكون الذي ترغب في التسجيل فيه");

  const [existing] = await db.select().from(schema.registrations).where(and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.userId, userId),
    componentId ? eq(schema.registrations.componentId, componentId) : sql`${schema.registrations.componentId} is null`));
  if (existing && existing.status !== "cancelled" && existing.status !== "rejected") throw new AppError("أنت مسجل مسبقاً");

  const capacity = componentId ? ev.components.find((c) => c.id === componentId)!.capacity : ev.capacity;
  let status = ev.registrationMode === "approval" ? "pending" : "confirmed";
  if (capacity && (await activeCount(eventId, componentId)) >= capacity) {
    if (!ev.waitlistEnabled) throw new AppError("اكتمل العدد");
    status = "waitlisted";
  }
  if (existing) {
    await db.update(schema.registrations).set({ status, updatedAt: new Date() }).where(eq(schema.registrations.id, existing.id));
  } else {
    await db.insert(schema.registrations).values({ eventId, componentId, userId, status });
  }
  const what = componentId ? ev.components.find((c) => c.id === componentId)!.title : ev.title;
  const msg = status === "confirmed" ? `تم تأكيد تسجيلك في «${what}»` : status === "pending" ? `تم استلام طلب تسجيلك في «${what}» وهو بانتظار الموافقة` : `أُضفت إلى قائمة الانتظار في «${what}»`;
  await notify([userId], { title: msg, link: `/app/events/${eventId}`, kind: "event" });
  return status;
}

export async function cancelRegistration(userId: string, registrationId: string) {
  const [reg] = await db.select().from(schema.registrations).where(and(eq(schema.registrations.id, registrationId), eq(schema.registrations.userId, userId)));
  if (!reg) throw new AppError("التسجيل غير موجود");
  await db.update(schema.registrations).set({ status: "cancelled", updatedAt: new Date() }).where(eq(schema.registrations.id, reg.id));
  if (reg.status === "confirmed" || reg.status === "pending") await promoteWaitlist(reg.eventId, reg.componentId);
}

/** ترقية أول شخص من قائمة الانتظار عند توفر مقعد */
export async function promoteWaitlist(eventId: string, componentId: string | null) {
  const ev = await getEventFull(eventId);
  if (!ev) return;
  const capacity = componentId ? ev.components.find((c) => c.id === componentId)?.capacity : ev.capacity;
  if (capacity && (await activeCount(eventId, componentId)) >= capacity) return;
  const [next] = await db.select().from(schema.registrations).where(and(eq(schema.registrations.eventId, eventId),
    componentId ? eq(schema.registrations.componentId, componentId) : sql`${schema.registrations.componentId} is null`,
    eq(schema.registrations.status, "waitlisted"))).orderBy(asc(schema.registrations.createdAt)).limit(1);
  if (!next) return;
  const status = ev.registrationMode === "approval" ? "pending" : "confirmed";
  await db.update(schema.registrations).set({ status, updatedAt: new Date() }).where(eq(schema.registrations.id, next.id));
  await notify([next.userId], { title: `توفر مقعد لك في «${ev.title}»`, body: status === "confirmed" ? "تم تأكيد تسجيلك" : "طلبك الآن بانتظار الموافقة", link: `/app/events/${eventId}`, kind: "event" });
}

export async function decideRegistration(actorId: string, registrationId: string, decision: "confirmed" | "rejected" | "cancelled") {
  const [reg] = await db.select().from(schema.registrations).where(eq(schema.registrations.id, registrationId));
  if (!reg) throw new AppError("التسجيل غير موجود");
  await db.update(schema.registrations).set({ status: decision, updatedAt: new Date() }).where(eq(schema.registrations.id, reg.id));
  const [ev] = await db.select({ title: schema.events.title }).from(schema.events).where(eq(schema.events.id, reg.eventId));
  await notify([reg.userId], { title: decision === "confirmed" ? `تمت الموافقة على تسجيلك في «${ev?.title}»` : `تم تحديث تسجيلك في «${ev?.title}»`, link: `/app/events/${reg.eventId}`, kind: "event" });
  if (decision !== "confirmed") await promoteWaitlist(reg.eventId, reg.componentId);
  await audit(actorId, `registration.${decision}`, "registration", reg.id);
}

/** المسجلون المؤكدون في مكون: المسجلون في الفعالية كاملة + المسجلون في المكون نفسه */
export async function componentRoster(eventId: string, componentId: string) {
  return db.select({ userId: schema.users.id, name: schema.users.fullName, email: schema.users.email, regId: schema.registrations.id, componentId: schema.registrations.componentId })
    .from(schema.registrations).innerJoin(schema.users, eq(schema.users.id, schema.registrations.userId))
    .where(and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.status, "confirmed"),
      sql`(${schema.registrations.componentId} is null or ${schema.registrations.componentId} = ${componentId})`))
    .orderBy(schema.users.fullName);
}

export async function markAttendance(actorId: string, componentId: string, entries: { userId: string; status: string }[]) {
  const [comp] = await db.select().from(schema.eventComponents).where(eq(schema.eventComponents.id, componentId));
  if (!comp) throw new AppError("المكون غير موجود");
  for (const e of entries) {
    if (!["present", "late", "absent", "excused"].includes(e.status)) continue;
    await db.insert(schema.attendance).values({ componentId, userId: e.userId, status: e.status, markedBy: actorId })
      .onConflictDoUpdate({ target: [schema.attendance.componentId, schema.attendance.userId], set: { status: e.status, markedBy: actorId, markedAt: new Date() } });
    if (e.status === "present" || e.status === "late") await awardPoints(e.userId, "event_attended", { type: "event_component", id: componentId });
  }
  await audit(actorId, "attendance.mark", "event_component", componentId, { count: entries.length });
}

/** نسبة حضور العضو في فعالية: على المكونات المطلوب حضورها ضمن ما سجّل فيه */
export async function attendanceRate(userId: string, eventId: string) {
  const regs = await db.select().from(schema.registrations).where(and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.userId, userId), eq(schema.registrations.status, "confirmed")));
  if (!regs.length) return null;
  const comps = await db.select().from(schema.eventComponents).where(and(eq(schema.eventComponents.eventId, eventId), eq(schema.eventComponents.attendanceRequired, true)));
  const whole = regs.some((r) => !r.componentId);
  const relevant = whole ? comps : comps.filter((c) => regs.some((r) => r.componentId === c.id));
  if (!relevant.length) return null;
  const att = await db.select().from(schema.attendance).where(and(eq(schema.attendance.userId, userId), inArray(schema.attendance.componentId, relevant.map((c) => c.id))));
  const present = att.filter((a) => a.status === "present" || a.status === "late").length;
  return { required: relevant.length, attended: present, rate: Math.round((present / relevant.length) * 100) };
}

export function certificateCode() {
  return "KM-" + randomBytes(5).toString("hex").toUpperCase();
}

/** إصدار الشهادات لمن استوفى شرط الحضور (قابل للتهيئة لكل فعالية) */
export async function issueCertificates(actorId: string, eventId: string) {
  const [ev] = await db.select().from(schema.events).where(eq(schema.events.id, eventId));
  if (!ev) throw new AppError("الفعالية غير موجودة");
  if (!ev.certificateEnabled) throw new AppError("الشهادات غير مفعلة لهذه الفعالية");
  const users = await db.selectDistinct({ userId: schema.registrations.userId }).from(schema.registrations)
    .where(and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.status, "confirmed")));
  let issued = 0, skipped = 0;
  for (const { userId } of users) {
    const r = await attendanceRate(userId, eventId);
    if (!r || r.rate < ev.certificateMinAttendance) { skipped++; continue; }
    const res = await db.insert(schema.certificates).values({
      code: certificateCode(), userId, eventId, title: ev.certificateTitle || `شهادة مشاركة — ${ev.title}`, attendanceRate: r.rate, issuedBy: actorId,
    }).onConflictDoNothing().returning();
    if (res.length) {
      issued++;
      await notify([userId], { title: "صدرت لك شهادة جديدة 🎓", body: ev.title, link: "/app/achievements", kind: "certificate" });
      await awardPoints(userId, "certificate_earned", { type: "certificate", id: res[0].id });
    }
  }
  await audit(actorId, "certificates.issue", "event", eventId, { issued, skipped });
  return { issued, skipped };
}

export async function eventStats(eventId: string) {
  const r = await db.execute<{ status: string; c: number }>(sql`select status, count(*)::int c from registrations where event_id = ${eventId} group by status`);
  const by: Record<string, number> = {};
  for (const x of r.rows) by[x.status] = Number(x.c);
  return by;
}

