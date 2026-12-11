"use server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { run, authed, str, req, int, bool, list, json, type ActionState } from "@/server/action";
import { AppError } from "@/server/services/applications";
import { register, cancelRegistration } from "@/server/services/events";
import { awardPoints } from "@/server/services/gamification";
import { notify, markRead } from "@/server/services/notifications";
import { submitAttempt, type Answers } from "@/server/services/diagnostics";
import { checkAudience } from "@/server/services/eligibility";
import { postPolicy, canView, isModerator, type ScopeType } from "@/server/services/community";
import { saveUpload } from "@/server/uploads";
import { audit } from "@/server/audit";

// ───── الأندية والمجالات ─────
export async function requestClubJoin(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const clubId = req(fd, "clubId", "النادي");
    const [club] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubId));
    if (!club || !club.active || club.visibility === "hidden") throw new AppError("النادي غير متاح");
    if (!club.registrationOpen) throw new AppError("التسجيل في هذا النادي مغلق حالياً");
    if (club.admissionMethod === "invite") throw new AppError("الانضمام إلى هذا النادي بالدعوة فقط");
    const chk = checkAudience(user.profile ? { gender: user.profile.gender, birthDate: user.profile.birthDate } : null, { gender: club.targetGender, minAge: club.minAge, maxAge: club.maxAge });
    if (!chk.ok) throw new AppError(chk.reason!);
    const [existing] = await db.select().from(schema.memberships).where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.clubId, clubId)));
    if (existing && ["active", "pending", "waitlist"].includes(existing.status)) throw new AppError("لديك عضوية أو طلب قائم في هذا النادي");
    const [cs] = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.clubId, clubId));
    if (cs && !cs.allowMultiClubMembership && club.kind === "club") {
      const [other] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId))
        .where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.status, "active"), eq(schema.clubs.kind, "club")));
      if ((other?.c ?? 0) > 0) throw new AppError("سياسة هذا النادي لا تسمح بالعضوية المتزامنة في أندية أخرى");
    }
    let status = club.admissionMethod === "open" ? "active" : "pending";
    if (status === "active" && club.capacity) {
      const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.memberships).where(and(eq(schema.memberships.clubId, clubId), eq(schema.memberships.status, "active")));
      if ((c?.c ?? 0) >= club.capacity) status = "waitlist";
    }
    await db.insert(schema.memberships).values({ userId: user.id, clubId, status, notes: str(fd, "note") })
      .onConflictDoUpdate({ target: [schema.memberships.userId, schema.memberships.clubId], set: { status, joinedAt: new Date(), notes: str(fd, "note") } });
    if (status === "pending") {
      const mgrs = await db.execute<{ user_id: string }>(sql`select distinct ur.user_id from user_roles ur join role_permissions rp on rp.role_id=ur.role_id
        where rp.permission_key='clubs.members' and (ur.scope_type='platform' or (ur.scope_type='club' and ur.scope_id=${clubId}))`);
      await notify(mgrs.rows.map((r) => r.user_id), { title: `طلب انضمام جديد إلى ${club.name}`, body: user.fullName, link: `/admin/clubs/${clubId}?tab=members`, kind: "membership" });
    }
    return { message: status === "active" ? `مرحباً بك في ${club.name}!` : status === "waitlist" ? "أُضفت إلى قائمة الانتظار" : "تم إرسال طلب الانضمام وهو بانتظار الموافقة" };
  }, "/app");
}

export async function joinSpecialization(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const specId = req(fd, "specializationId", "المجموعة");
    const [spec] = await db.select().from(schema.specializations).where(eq(schema.specializations.id, specId));
    if (!spec || !spec.active) throw new AppError("المجموعة غير متاحة");
    const [m] = await db.select().from(schema.memberships).where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.clubId, spec.clubId), eq(schema.memberships.status, "active")));
    if (!m) throw new AppError("مجموعات هذا المجتمع متاحة لأعضائه فقط");
    const [club] = await db.select({ enabled: schema.clubs.interestGroupsEnabled }).from(schema.clubs).where(eq(schema.clubs.id, spec.clubId));
    if (!club?.enabled) throw new AppError("هذا المجتمع لا يتيح الانضمام إلى مجموعات الاهتمام");
    const [cs] = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.clubId, spec.clubId));
    const policy = spec.joinPolicy ?? cs?.specializationJoinPolicy ?? "approval";
    if (policy === "assigned") throw new AppError("يُسند الأعضاء لهذه المجموعة من قبل مشرفها");
    if (cs?.maxSpecializationsPerMember) {
      const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.specializationMembers)
        .innerJoin(schema.specializations, eq(schema.specializations.id, schema.specializationMembers.specializationId))
        .where(and(eq(schema.specializationMembers.userId, user.id), eq(schema.specializations.clubId, spec.clubId), sql`${schema.specializationMembers.status} in ('active','pending')`));
      if ((c?.c ?? 0) >= cs.maxSpecializationsPerMember) throw new AppError(`الحد الأقصى ${cs.maxSpecializationsPerMember} مجموعات اهتمام لكل عضو في هذا المجتمع`);
    }
    if (spec.capacity) {
      const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.specializationMembers).where(and(eq(schema.specializationMembers.specializationId, specId), eq(schema.specializationMembers.status, "active")));
      if ((c?.c ?? 0) >= spec.capacity) throw new AppError("اكتملت الطاقة الاستيعابية لهذه المجموعة");
    }
    const status = policy === "open" ? "active" : "pending";
    const [hasPrimary] = await db.select({ id: schema.specializationMembers.id }).from(schema.specializationMembers).where(and(eq(schema.specializationMembers.userId, user.id), eq(schema.specializationMembers.isPrimary, true)));
    await db.insert(schema.specializationMembers).values({ specializationId: specId, userId: user.id, status, isPrimary: status === "active" && !hasPrimary })
      .onConflictDoUpdate({ target: [schema.specializationMembers.specializationId, schema.specializationMembers.userId], set: { status, joinedAt: new Date(), isPrimary: status === "active" && !hasPrimary } });
    if (spec.supervisorUserId && status === "pending") await notify([spec.supervisorUserId], { title: `طلب انضمام إلى مجموعة ${spec.name}`, body: user.fullName, link: `/admin/specializations/${spec.id}?tab=members`, kind: "membership" });
    return { message: status === "active" ? `انضممت إلى ${spec.name}` : "تم إرسال طلبك للمشرف" };
  }, "/app");
}

export async function leaveSpecialization(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    await db.update(schema.specializationMembers).set({ status: "ended", isPrimary: false })
      .where(and(eq(schema.specializationMembers.userId, user.id), eq(schema.specializationMembers.specializationId, req(fd, "specializationId", "المجموعة"))));
    return { message: "تم الانسحاب من المجموعة" };
  }, "/app");
}

export async function respondGroupInvite(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const groupId = req(fd, "groupId", "المجموعة"), accept = str(fd, "decision") === "accept";
    const r = await db.update(schema.groupMembers).set({ status: accept ? "active" : "declined", joinedAt: new Date() })
      .where(and(eq(schema.groupMembers.groupId, groupId), eq(schema.groupMembers.userId, user.id), eq(schema.groupMembers.status, "invited"))).returning();
    if (!r.length) throw new AppError("لا توجد دعوة قائمة");
    return { message: accept ? "انضممت إلى المجموعة" : "تم الاعتذار عن الدعوة" };
  }, "/app");
}

// ───── الفعاليات ─────
export async function registerEvent(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const status = await register(user.id, req(fd, "eventId", "الفعالية"), str(fd, "componentId"));
    return { message: status === "confirmed" ? "تم تأكيد تسجيلك" : status === "pending" ? "تم إرسال طلب التسجيل وهو بانتظار الموافقة" : "أُضفت إلى قائمة الانتظار" };
  }, "/app");
}

export async function cancelEventRegistration(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    await cancelRegistration(user.id, req(fd, "registrationId", "التسجيل"));
    return { message: "تم إلغاء التسجيل" };
  }, "/app");
}

export async function submitEvaluation(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const eventId = req(fd, "eventId", "الفعالية"), componentId = str(fd, "componentId");
    const rating = int(fd, "rating");
    if (!rating || rating < 1 || rating > 5) throw new AppError("اختر تقييماً من 1 إلى 5");
    const [reg] = await db.select().from(schema.registrations).where(and(eq(schema.registrations.eventId, eventId), eq(schema.registrations.userId, user.id), eq(schema.registrations.status, "confirmed")));
    if (!reg) throw new AppError("التقييم متاح للمسجلين فقط");
    await db.delete(schema.evaluations).where(and(eq(schema.evaluations.eventId, eventId), eq(schema.evaluations.userId, user.id),
      componentId ? eq(schema.evaluations.componentId, componentId) : sql`${schema.evaluations.componentId} is null`));
    await db.insert(schema.evaluations).values({ eventId, componentId, userId: user.id, rating, comment: str(fd, "comment") });
    return { message: "شكراً لتقييمك" };
  }, "/app");
}

export async function submitAssignment(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const componentId = req(fd, "componentId", "المكون");
    const [c] = await db.select().from(schema.eventComponents).where(eq(schema.eventComponents.id, componentId));
    if (!c?.assignment) throw new AppError("لا يوجد تكليف");
    const [reg] = await db.select().from(schema.registrations).where(and(eq(schema.registrations.eventId, c.eventId), eq(schema.registrations.userId, user.id), eq(schema.registrations.status, "confirmed")));
    if (!reg) throw new AppError("التسليم متاح للمسجلين فقط");
    const file = await saveUpload(fd.get("file") as File | null);
    const content = str(fd, "content"), url = file?.url ?? str(fd, "url");
    if (!content && !url) throw new AppError("أضف نص التسليم أو رابطاً أو ملفاً");
    await db.insert(schema.assignmentSubmissions).values({ componentId, userId: user.id, content, url })
      .onConflictDoUpdate({ target: [schema.assignmentSubmissions.componentId, schema.assignmentSubmissions.userId], set: { content, url, createdAt: new Date() } });
    await awardPoints(user.id, "assignment_submitted", { type: "event_component", id: componentId });
    return { message: "تم تسليم التكليف" };
  }, "/app");
}

// ───── التشخيص ─────
export async function submitDiagnostic(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const testId = req(fd, "testId", "الاختبار");
    const answers: Answers = {};
    for (const [k, v] of fd.entries()) {
      if (!k.startsWith("q_") || typeof v !== "string") continue;
      const qid = k.slice(2);
      if (k.endsWith("_scale")) { answers[qid.replace(/_scale$/, "")] = Number(v); continue; }
      const prev = answers[qid];
      answers[qid] = prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [String(prev), v];
    }
    // أسئلة الاختيار المتعدد تُحفظ دائماً كمصفوفة
    for (const k of list(fd, "multi_ids")) { const v = answers[k]; if (v !== undefined && !Array.isArray(v)) answers[k] = [String(v)]; }
    await submitAttempt(user.id, testId, answers);
    // نقل الطلب من «بانتظار الاختبار التشخيصي» إلى «قيد المراجعة» تلقائياً إن وُجدت الحالتان
    await db.execute(sql`update membership_applications set status_key = 'under_review', updated_at = now()
      where user_id = ${user.id} and status_key = 'awaiting_diagnostic' and exists (select 1 from application_statuses where key='under_review' and active)`);
    return { message: "تم حفظ إجاباتك وتحليلها", redirect: "/app/diagnostic?done=1" };
  }, "/app");
}

// ───── المجتمع ─────
export async function createPost(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    const scopeType = req(fd, "scopeType", "النطاق") as ScopeType;
    if (!["platform", "club", "specialization", "group"].includes(scopeType)) throw new AppError("نطاق غير صالح");
    const scopeId = scopeType === "platform" ? null : req(fd, "scopeId", "النطاق");
    const kind = str(fd, "kind") ?? "post";
    if (!["post", "question", "announcement", "project"].includes(kind)) throw new AppError("نوع غير صالح");
    const content = req(fd, "content", "المحتوى");
    if (content.length > 5000) throw new AppError("المحتوى طويل جداً");
    const policy = await postPolicy(access, scopeType, scopeId, kind);
    if (!policy.ok) throw new AppError(policy.reason!);
    const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 4);
    const attachments = [];
    for (const f of files) { const s = await saveUpload(f); if (s) attachments.push(s); }
    const [p] = await db.insert(schema.posts).values({
      authorId: user.id, scopeType, scopeId, kind, title: str(fd, "title"), content, attachments, status: policy.status!,
      pinned: kind === "announcement" && bool(fd, "pinned"), projectId: str(fd, "projectId"),
    }).returning();
    if (p.status === "published") await awardPoints(user.id, "post_created", { type: "post", id: p.id });
    return { message: p.status === "pending" ? "تم إرسال مشاركتك وستظهر بعد مراجعة المشرف" : "تم النشر" };
  }, "/app");
}

export async function addComment(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    const postId = req(fd, "postId", "المشاركة"), content = req(fd, "content", "التعليق");
    const [p] = await db.select().from(schema.posts).where(eq(schema.posts.id, postId));
    if (!p || p.status !== "published") throw new AppError("المشاركة غير متاحة");
    if (!(await canView(access, p.scopeType as ScopeType, p.scopeId))) throw new AppError("لا يمكنك التعليق هنا");
    const [c] = await db.insert(schema.comments).values({ postId, authorId: user.id, content: content.slice(0, 2000) }).returning();
    if (p.authorId !== user.id) await notify([p.authorId], { title: `${user.fullName.split(" ")[0]} علّق على مشاركتك`, link: postLink(p), kind: "comment" });
    await awardPoints(user.id, "comment_created", { type: "comment", id: c.id });
    return { message: "تمت إضافة التعليق" };
  }, "/app");
}

function postLink(p: { scopeType: string; scopeId: string | null }) {
  if (p.scopeType === "group") return `/app/groups/${p.scopeId}`;
  if (p.scopeType === "specialization") return `/app/specializations/${p.scopeId}`;
  if (p.scopeType === "club") return `/app/communities/${p.scopeId}?tab=feed`;
  return "/app/posts";
}

export async function toggleReaction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    const postId = req(fd, "postId", "المشاركة");
    const [p] = await db.select().from(schema.posts).where(eq(schema.posts.id, postId));
    if (!p || !(await canView(access, p.scopeType as ScopeType, p.scopeId))) throw new AppError("غير متاح");
    const del = await db.delete(schema.reactions).where(and(eq(schema.reactions.postId, postId), eq(schema.reactions.userId, user.id))).returning();
    if (!del.length) await db.insert(schema.reactions).values({ postId, userId: user.id });
    return { message: del.length ? "تم إلغاء الإعجاب" : "أعجبك هذا" };
  }, "/app");
}

export async function reportContent(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    await db.insert(schema.contentReports).values({ reporterId: user.id, entityType: req(fd, "entityType", "النوع"), entityId: req(fd, "entityId", "المعرف"), reason: str(fd, "reason") });
    return { message: "شكراً، تم إرسال البلاغ للمشرفين" };
  }, "/app");
}

export async function deleteOwnPost(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    const [p] = await db.select().from(schema.posts).where(eq(schema.posts.id, req(fd, "postId", "المشاركة")));
    if (!p) throw new AppError("غير موجودة");
    if (p.authorId !== user.id && !(await isModerator(access, p.scopeType as ScopeType, p.scopeId))) throw new AppError("لا يمكنك حذف هذه المشاركة");
    await db.delete(schema.posts).where(eq(schema.posts.id, p.id));
    await audit(user.id, "post.delete", "post", p.id);
    return { message: "تم الحذف" };
  }, "/app");
}

// ───── المشروعات والإنجازات ─────
export async function saveProject(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const id = str(fd, "id");
    const data = {
      title: req(fd, "title", "عنوان المشروع"), description: str(fd, "description"), status: str(fd, "status") ?? "in_progress",
      groupId: str(fd, "groupId"), specializationId: str(fd, "specializationId"), links: json<{ title: string; url: string }[]>(fd, "links", []).filter((l) => /^https?:\/\//.test(l.url ?? "")),
    };
    if (data.groupId) {
      const [gm] = await db.select().from(schema.groupMembers).where(and(eq(schema.groupMembers.groupId, data.groupId), eq(schema.groupMembers.userId, user.id), eq(schema.groupMembers.status, "active")));
      if (!gm) throw new AppError("لست عضواً في الفريق المحدد");
    }
    if (data.specializationId) {
      const [sm] = await db.select().from(schema.specializationMembers).where(and(eq(schema.specializationMembers.specializationId, data.specializationId), eq(schema.specializationMembers.userId, user.id), eq(schema.specializationMembers.status, "active")));
      if (!sm) throw new AppError("لست عضواً في مجموعة الاهتمام المحددة");
    }
    if (id) {
      const r = await db.update(schema.projects).set({ ...data, updatedAt: new Date() }).where(and(eq(schema.projects.id, id), eq(schema.projects.ownerId, user.id))).returning();
      if (!r.length) throw new AppError("لا يمكنك تعديل هذا المشروع");
      return { message: "تم تحديث المشروع" };
    }
    const [p] = await db.insert(schema.projects).values({ ...data, ownerId: user.id }).returning();
    await db.insert(schema.projectMembers).values({ projectId: p.id, userId: user.id });
    await awardPoints(user.id, "project_created", { type: "project", id: p.id });
    if (bool(fd, "share") && data.groupId) {
      await db.insert(schema.posts).values({ authorId: user.id, scopeType: "group", scopeId: data.groupId, kind: "project", title: p.title, content: p.description ?? p.title, projectId: p.id });
    }
    return { message: "تمت إضافة المشروع" };
  }, "/app");
}

export async function addAchievement(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const file = await saveUpload(fd.get("evidence") as File | null);
    await db.insert(schema.achievements).values({
      userId: user.id, title: req(fd, "title", "عنوان الإنجاز"), description: str(fd, "description"), kind: str(fd, "kind") ?? "other",
      achievedAt: str(fd, "achievedAt"), evidenceUrl: file?.url ?? str(fd, "evidenceUrl"), status: "pending",
    });
    return { message: "تمت إضافة الإنجاز وسيظهر موثقاً بعد تحقق الإدارة" };
  }, "/app");
}

// ───── الملف الشخصي والخصوصية ─────
export async function updateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const avatar = await saveUpload(fd.get("avatar") as File | null, { imagesOnly: true });
    await db.update(schema.users).set({ fullName: req(fd, "fullName", "الاسم"), phone: str(fd, "phone"), ...(avatar ? { avatarUrl: avatar.url } : {}), updatedAt: new Date() }).where(eq(schema.users.id, user.id));
    await db.insert(schema.memberProfiles).values({ userId: user.id }).onConflictDoNothing();
    await db.update(schema.memberProfiles).set({
      city: str(fd, "city"), educationLevel: str(fd, "educationLevel"), bio: str(fd, "bio"), hobbies: str(fd, "hobbies"), skills: str(fd, "skills"),
      experience: str(fd, "experience"), goals: str(fd, "goals"), showInLeaderboard: bool(fd, "showInLeaderboard"), updatedAt: new Date(),
      // تاريخ الميلاد والجنس يُستكملان مرة واحدة فقط، وتعديلهما لاحقاً عبر الإدارة
      ...(!user.profile?.birthDate && str(fd, "birthDate") ? { birthDate: str(fd, "birthDate") } : {}),
      ...(!user.profile?.gender && str(fd, "gender") ? { gender: str(fd, "gender") as "male" | "female" } : {}),
    }).where(eq(schema.memberProfiles.userId, user.id));
    return { message: "تم تحديث ملفك الشخصي" };
  }, "/app");
}

export async function requestData(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const type = req(fd, "type", "نوع الطلب");
    if (!["delete", "export", "correct"].includes(type)) throw new AppError("نوع غير صالح");
    await db.insert(schema.dataRequests).values({ userId: user.id, type, details: str(fd, "details") });
    await audit(user.id, "privacy.request", "data_request", null, { type });
    return { message: "تم استلام طلبك وسيعالج وفق سياسة حماية البيانات" };
  }, "/app");
}

export async function readNotifications(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    await markRead(user.id, list(fd, "ids"));
    return { message: "تم التعليم كمقروء" };
  }, "/app");
}

// ───── مجالات الاهتمام (منفصلة عن مجموعات الاهتمام: لا تُنشئ عضوية في أي مجموعة) ─────
export async function saveInterestProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    const active = new Set((await db.select({ id: schema.interests.id }).from(schema.interests).where(eq(schema.interests.active, true))).map((x) => x.id));
    const ids = [...active];
    const fav = ids.filter((x) => str(fd, `st_${x}`) === "interest");
    const exp = ids.filter((x) => str(fd, `st_${x}`) === "explore");
    const existing = await db.select().from(schema.memberInterests).where(eq(schema.memberInterests.userId, user.id));
    await db.transaction(async (tx) => {
      await tx.delete(schema.memberInterests).where(eq(schema.memberInterests.userId, user.id));
      const rows = [
        ...fav.map((interestId) => {
          const old = existing.find((e) => e.interestId === interestId && e.kind === "interest");
          const lv = int(fd, `level_${interestId}`);
          return { userId: user.id, interestId, kind: "interest", source: old?.source ?? "self", level: lv && lv >= 1 && lv <= 5 ? lv : null };
        }),
        ...exp.map((interestId) => ({ userId: user.id, interestId, kind: "explore", source: existing.find((e) => e.interestId === interestId && e.kind === "explore")?.source ?? "self", level: null })),
      ];
      if (rows.length) await tx.insert(schema.memberInterests).values(rows);
    });
    return { message: "حُفظت مجالات اهتمامك" };
  }, "/app");
}
