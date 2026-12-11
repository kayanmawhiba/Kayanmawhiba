"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { run, authed, str, req, int, bool, list, json, type ActionState } from "@/server/action";
import { AppError } from "@/server/services/applications";
import { ForbiddenError } from "@/server/rbac";
import { saveEvent, decideRegistration, markAttendance, issueCertificates, getEventFull, type TargetInput } from "@/server/services/events";
import { notify } from "@/server/services/notifications";
import { saveUpload } from "@/server/uploads";
import { audit } from "@/server/audit";
import { parseLocalDateTime } from "@/lib/utils";
import type { Permission } from "@/server/permissions";

async function eventGuard(perm: Permission, eventId: string) {
  const ctx = await authed();
  if (!(await ctx.access.canOnEvent(perm, eventId))) throw new ForbiddenError();
  return ctx;
}

/** يتحقق أن المنشئ يملك صلاحية على كل نطاق يستهدفه (أو المنصة لاستهداف الجميع) */
async function checkTargets(targets: TargetInput[]) {
  const { access } = await authed();
  for (const t of targets) {
    if (t.targetType === "all") { if (!access.isPlatform("events.manage")) throw new ForbiddenError("استهداف جميع الأعضاء متاح لإدارة المنصة"); continue; }
    if (!t.targetId) throw new AppError("نطاق غير مكتمل");
    let ok = false;
    if (t.targetType === "club") ok = access.can("events.manage", { clubId: t.targetId });
    if (t.targetType === "specialization") {
      const [s] = await db.select({ clubId: schema.specializations.clubId }).from(schema.specializations).where(eq(schema.specializations.id, t.targetId));
      ok = access.can("events.manage", { specializationId: t.targetId, clubId: s?.clubId });
    }
    if (t.targetType === "group") ok = access.can("events.manage", { groupId: t.targetId });
    if (!ok) throw new ForbiddenError("لا تملك صلاحية على أحد نطاقات الاستهداف المحددة");
  }
}

export async function saveEventAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(fd, "id");
    const { user, access } = id ? await eventGuard("events.manage", id) : await authed();
    if (!access.any("events.manage")) throw new ForbiddenError();
    const targets: TargetInput[] = [];
    if (bool(fd, "target_all")) targets.push({ targetType: "all", targetId: null });
    for (const t of ["club", "specialization", "group"] as const) for (const v of list(fd, `target_${t}`)) targets.push({ targetType: t, targetId: v });
    await checkTargets(targets);
    const cover = await saveUpload(fd.get("cover") as File | null, { imagesOnly: true });
    const eventId = await saveEvent(user.id, {
      id: id ?? undefined, title: req(fd, "title", "عنوان الفعالية"), summary: str(fd, "summary"), description: str(fd, "description"),
      typeId: str(fd, "typeId"), structure: str(fd, "structure") ?? "single", startAt: parseLocalDateTime(str(fd, "startAt")), endAt: parseLocalDateTime(str(fd, "endAt")),
      location: str(fd, "location"), onlineUrl: str(fd, "onlineUrl"), capacity: int(fd, "capacity"),
      registrationMode: str(fd, "registrationMode") ?? "auto", registrationLevel: str(fd, "registrationLevel") ?? "event",
      registrationOpensAt: parseLocalDateTime(str(fd, "registrationOpensAt")), registrationClosesAt: parseLocalDateTime(str(fd, "registrationClosesAt")),
      waitlistEnabled: bool(fd, "waitlistEnabled"), eligibleGender: (str(fd, "eligibleGender") ?? "both") as "male" | "female" | "both",
      eligibleMinAge: int(fd, "eligibleMinAge"), eligibleMaxAge: int(fd, "eligibleMaxAge"), eligibilityNotes: str(fd, "eligibilityNotes"),
      certificateEnabled: bool(fd, "certificateEnabled"), certificateMinAttendance: int(fd, "certificateMinAttendance") ?? 75, certificateTitle: str(fd, "certificateTitle"),
      ...(cover ? { coverUrl: cover.url } : {}),
    }, targets);
    await audit(user.id, id ? "event.update" : "event.create", "event", eventId);
    return { message: id ? "تم حفظ الفعالية" : "تم إنشاء الفعالية — أضف مكوناتها ثم انشرها", redirect: id ? undefined : `/admin/events/${eventId}?tab=components` };
  }, "/admin");
}

export async function setEventStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = req(fd, "id", "الفعالية"), status = req(fd, "status", "الحالة");
    if (!["draft", "published", "closed", "cancelled", "archived"].includes(status)) throw new AppError("حالة غير صالحة");
    const { user } = await eventGuard("events.manage", id);
    const ev = await getEventFull(id);
    if (!ev) throw new AppError("غير موجودة");
    if (status === "published" && !ev.startAt && !ev.components.some((c) => c.startAt)) throw new AppError("حدد موعد الفعالية أو مكوناتها قبل النشر");
    await db.update(schema.events).set({ status, updatedAt: new Date() }).where(eq(schema.events.id, id));
    const regs = await db.selectDistinct({ u: schema.registrations.userId }).from(schema.registrations).where(and(eq(schema.registrations.eventId, id), inArray(schema.registrations.status, ["confirmed", "pending", "waitlisted"])));
    if (status === "cancelled") await notify(regs.map((r) => r.u), { title: `تم إلغاء الفعالية «${ev.title}»`, link: `/app/events/${id}`, kind: "event" });
    if (status === "published" && bool(fd, "notifyTargets")) {
      const ids = await db.execute<{ user_id: string }>(sql`
        select distinct u.user_id from (
          select m.user_id from memberships m join event_targets t on t.target_type='club' and t.target_id=m.club_id where t.event_id=${id} and m.status='active'
          union select s.user_id from specialization_members s join event_targets t on t.target_type='specialization' and t.target_id=s.specialization_id where t.event_id=${id} and s.status='active'
          union select g.user_id from group_members g join event_targets t on t.target_type='group' and t.target_id=g.group_id where t.event_id=${id} and g.status='active'
          union select x.id from users x where x.status='active' and exists (select 1 from event_targets t where t.event_id=${id} and t.target_type='all')
        ) u`);
      await notify(ids.rows.map((r) => r.user_id), { title: `فعالية جديدة: ${ev.title}`, body: ev.summary ?? undefined, link: `/app/events/${id}`, kind: "event" });
    }
    await audit(user.id, "event.status", "event", id, { status });
    return { message: "تم تحديث حالة الفعالية" };
  }, "/admin");
}

export async function deleteEvent(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = req(fd, "id", "الفعالية");
    const { user } = await eventGuard("events.manage", id);
    const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.registrations).where(eq(schema.registrations.eventId, id));
    if ((c?.c ?? 0) > 0) throw new AppError("لا يمكن حذف فعالية بها تسجيلات؛ يمكنك إلغاؤها أو أرشفتها");
    await db.delete(schema.events).where(eq(schema.events.id, id));
    await audit(user.id, "event.delete", "event", id);
    return { message: "تم الحذف", redirect: "/admin/events" };
  }, "/admin");
}

export async function saveComponent(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const eventId = req(fd, "eventId", "الفعالية");
    const { user } = await eventGuard("events.manage", eventId);
    const id = str(fd, "id");
    const startAt = parseLocalDateTime(str(fd, "startAt"));
    let endAt = parseLocalDateTime(str(fd, "endAt"));
    const dur = int(fd, "duration");
    if (!endAt && startAt && dur) endAt = new Date(startAt.getTime() + dur * 60000);
    if (startAt && endAt && endAt < startAt) throw new AppError("وقت النهاية قبل وقت البداية");
    const materials = json<{ title: string; url: string }[]>(fd, "materials", []).filter((m) => m.url);
    const file = await saveUpload(fd.get("materialFile") as File | null);
    if (file) materials.push({ title: file.name, url: file.url });
    const data = {
      eventId, typeId: str(fd, "typeId"), title: req(fd, "title", "عنوان المكون"), description: str(fd, "description"),
      presenterName: str(fd, "presenterName"), presenterUserId: str(fd, "presenterUserId"), startAt, endAt,
      location: str(fd, "location"), onlineUrl: str(fd, "onlineUrl"), capacity: int(fd, "capacity"), conditions: str(fd, "conditions"),
      attendanceRequired: bool(fd, "attendanceRequired"), materials, assignment: str(fd, "assignment"), evaluationEnabled: bool(fd, "evaluationEnabled"),
      sortOrder: int(fd, "sortOrder") ?? 0,
    };
    if (id) await db.update(schema.eventComponents).set(data).where(and(eq(schema.eventComponents.id, id), eq(schema.eventComponents.eventId, eventId)));
    else await db.insert(schema.eventComponents).values(data);
    // تحديث مدى الفعالية تلقائياً ليشمل جميع مكوناتها
    await db.execute(sql`update events e set
      start_at = coalesce((select min(start_at) from event_components where event_id = e.id), e.start_at),
      end_at = greatest(coalesce((select max(coalesce(end_at,start_at)) from event_components where event_id = e.id), e.end_at), e.end_at)
      where e.id = ${eventId}`);
    if (data.presenterUserId) {
      const [role] = await db.select().from(schema.roles).where(eq(schema.roles.key, "trainer"));
      if (role) await db.insert(schema.userRoles).values({ userId: data.presenterUserId, roleId: role.id, scopeType: "event", scopeId: eventId, grantedBy: user.id }).onConflictDoNothing();
    }
    await audit(user.id, id ? "component.update" : "component.create", "event", eventId, { title: data.title });
    return { message: id ? "تم حفظ المكون" : "تمت إضافة المكون" };
  }, "/admin");
}

export async function deleteComponent(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const eventId = req(fd, "eventId", "الفعالية");
    const { user } = await eventGuard("events.manage", eventId);
    const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.eventComponents).where(eq(schema.eventComponents.eventId, eventId));
    if ((c?.c ?? 0) <= 1) throw new AppError("يجب أن تحتوي الفعالية على مكون واحد على الأقل");
    await db.delete(schema.eventComponents).where(and(eq(schema.eventComponents.id, req(fd, "id", "المكون")), eq(schema.eventComponents.eventId, eventId)));
    await audit(user.id, "component.delete", "event", eventId);
    return { message: "تم حذف المكون" };
  }, "/admin");
}

export async function decideRegistrations(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const eventId = req(fd, "eventId", "الفعالية");
    const { user } = await eventGuard("events.attendance", eventId);
    const decision = req(fd, "decision", "القرار") as "confirmed" | "rejected" | "cancelled";
    const ids = list(fd, "regIds");
    if (!ids.length) throw new AppError("اختر تسجيلاً واحداً على الأقل");
    const owned = await db.select({ id: schema.registrations.id }).from(schema.registrations).where(and(eq(schema.registrations.eventId, eventId), inArray(schema.registrations.id, ids)));
    for (const r of owned) await decideRegistration(user.id, r.id, decision);
    return { message: `تم تحديث ${owned.length} تسجيل` };
  }, "/admin");
}

export async function addRegistrant(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const eventId = req(fd, "eventId", "الفعالية");
    const { user } = await eventGuard("events.attendance", eventId);
    const [u] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${req(fd, "email", "البريد").toLowerCase()}`);
    if (!u) throw new AppError("لا يوجد مستخدم بهذا البريد");
    const componentId = str(fd, "componentId");
    const [ex] = await db.select().from(schema.registrations).where(and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.userId, u.id), componentId ? eq(schema.registrations.componentId, componentId) : sql`${schema.registrations.componentId} is null`));
    if (ex) await db.update(schema.registrations).set({ status: "confirmed", updatedAt: new Date() }).where(eq(schema.registrations.id, ex.id));
    else await db.insert(schema.registrations).values({ eventId, componentId, userId: u.id, status: "confirmed", note: "أضيف من الإدارة" });
    const [ev] = await db.select().from(schema.events).where(eq(schema.events.id, eventId));
    await notify([u.id], { title: `تم تسجيلك في «${ev.title}»`, link: `/app/events/${eventId}`, kind: "event" });
    await audit(user.id, "registration.add", "event", eventId, { userId: u.id });
    return { message: "تمت إضافة المشارك" };
  }, "/admin");
}

export async function saveAttendance(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const eventId = req(fd, "eventId", "الفعالية"), componentId = req(fd, "componentId", "المكون");
    const { user } = await eventGuard("events.attendance", eventId);
    const entries: { userId: string; status: string }[] = [];
    for (const [k, v] of fd.entries()) if (k.startsWith("att_") && typeof v === "string" && v) entries.push({ userId: k.slice(4), status: v });
    if (!entries.length) throw new AppError("لم يتم تحديد أي حالة حضور");
    await markAttendance(user.id, componentId, entries);
    return { message: `تم حفظ حضور ${entries.length} مشارك` };
  }, "/admin");
}

export async function issueCertificatesAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const eventId = req(fd, "eventId", "الفعالية");
    const { user } = await eventGuard("events.manage", eventId);
    const r = await issueCertificates(user.id, eventId);
    return { message: `صدرت ${r.issued} شهادة جديدة، ولم يستوفِ ${r.skipped} مشارك الشروط (أو لديهم شهادات سابقة)` };
  }, "/admin");
}

export async function gradeSubmission(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const eventId = req(fd, "eventId", "الفعالية");
    const { user } = await eventGuard("events.attendance", eventId);
    const grade = int(fd, "grade");
    await db.update(schema.assignmentSubmissions).set({ grade, feedback: str(fd, "feedback") }).where(eq(schema.assignmentSubmissions.id, req(fd, "id", "التسليم")));
    await audit(user.id, "submission.grade", "event", eventId);
    return { message: "تم حفظ التقييم" };
  }, "/admin");
}

export async function notifyRegistrants(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const eventId = req(fd, "eventId", "الفعالية");
    const { user } = await eventGuard("events.attendance", eventId);
    const statuses = list(fd, "statuses");
    const regs = await db.selectDistinct({ u: schema.registrations.userId }).from(schema.registrations).where(and(eq(schema.registrations.eventId, eventId), inArray(schema.registrations.status, statuses.length ? statuses : ["confirmed"])));
    const n = await notify(regs.map((r) => r.u), { title: req(fd, "title", "العنوان"), body: str(fd, "body") ?? undefined, link: `/app/events/${eventId}`, kind: "event" });
    await audit(user.id, "event.notify", "event", eventId, { count: n });
    return { message: `تم إرسال الإشعار إلى ${n} مشارك` };
  }, "/admin");
}
