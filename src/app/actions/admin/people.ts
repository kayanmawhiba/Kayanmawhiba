"use server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { run, guard, authed, str, req, int, list, bool, type ActionState } from "@/server/action";
import { AppError, changeApplicationStatus } from "@/server/services/applications";
import { ForbiddenError } from "@/server/rbac";
import { hashPassword, passwordProblem } from "@/server/auth";
import { audit } from "@/server/audit";
import { notify } from "@/server/services/notifications";
import { manualPoints, evaluateBadges, awardPoints } from "@/server/services/gamification";

// ───────────── طلبات العضوية ─────────────
export async function changeApplication(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const applicationId = req(fd, "applicationId", "الطلب"), toStatus = req(fd, "toStatus", "الحالة");
    const [app] = await db.select().from(schema.membershipApplications).where(eq(schema.membershipApplications.id, applicationId));
    if (!app) throw new AppError("الطلب غير موجود");
    const [st] = await db.select().from(schema.applicationStatuses).where(eq(schema.applicationStatuses.key, toStatus));
    const targetClubId = str(fd, "targetClubId") ?? st?.defaultClubId ?? null;
    const { user, access } = await authed();
    // مراجع النادي يقرر فقط ضمن ناديه؛ مراجع المنصة على الكل
    const scopeClub = targetClubId ?? app.requestedClubId ?? app.targetClubId;
    if (!access.isPlatform("applications.review") && !(scopeClub && access.can("applications.review", { clubId: scopeClub }))) throw new ForbiddenError();
    await changeApplicationStatus({ applicationId, toStatus, targetClubId, reason: str(fd, "reason"), actorId: user.id, enforceAudience: !bool(fd, "override") });
    return { message: "تم تحديث حالة الطلب وإشعار المشارك" };
  }, "/admin");
}

export async function saveResultNotes(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("diagnostics.view_results");
    await db.update(schema.diagnosticResults).set({ reviewerNotes: str(fd, "notes") }).where(eq(schema.diagnosticResults.id, req(fd, "id", "النتيجة")));
    await audit(user.id, "diagnostic.notes", "diagnostic_result", str(fd, "id"));
    return { message: "تم حفظ ملاحظات المختص" };
  }, "/admin");
}

// ───────────── الأعضاء ─────────────
export async function setUserStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    if (!access.isPlatform("members.manage")) throw new ForbiddenError();
    const userId = req(fd, "userId", "المستخدم"), status = req(fd, "status", "الحالة");
    if (!["active", "suspended"].includes(status)) throw new AppError("حالة غير صالحة");
    if (userId === user.id) throw new AppError("لا يمكنك تعليق حسابك");
    const reason = str(fd, "reason");
    if (status === "suspended" && !reason) throw new AppError("سجّل سبب التعليق");
    await db.update(schema.users).set({ status: status as "active" | "suspended", suspendedReason: status === "suspended" ? reason : null, updatedAt: new Date() }).where(eq(schema.users.id, userId));
    if (status === "suspended") await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
    await audit(user.id, `user.${status}`, "user", userId, { reason });
    return { message: status === "suspended" ? "تم تعليق الحساب وإنهاء جلساته" : "تم تفعيل الحساب" };
  }, "/admin");
}

export async function adminUpdateProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    if (!access.isPlatform("members.manage")) throw new ForbiddenError();
    const userId = req(fd, "userId", "المستخدم");
    const email = req(fd, "email", "البريد");
    const [dup] = await db.select().from(schema.users).where(and(sql`lower(${schema.users.email}) = ${email.toLowerCase()}`, sql`${schema.users.id} <> ${userId}`));
    if (dup) throw new AppError("البريد مستخدم لحساب آخر");
    await db.update(schema.users).set({ fullName: req(fd, "fullName", "الاسم"), email, phone: str(fd, "phone"), updatedAt: new Date() }).where(eq(schema.users.id, userId));
    await db.insert(schema.memberProfiles).values({ userId }).onConflictDoNothing();
    await db.update(schema.memberProfiles).set({ birthDate: str(fd, "birthDate"), gender: str(fd, "gender") as "male" | "female" | null, city: str(fd, "city"), educationLevel: str(fd, "educationLevel") }).where(eq(schema.memberProfiles.userId, userId));
    await audit(user.id, "user.profile_update", "user", userId);
    return { message: "تم حفظ البيانات" };
  }, "/admin");
}

export async function resetUserPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    if (!access.isPlatform("members.manage")) throw new ForbiddenError();
    const userId = req(fd, "userId", "المستخدم"), pw = req(fd, "password", "كلمة المرور");
    const p = passwordProblem(pw); if (p) throw new AppError(p);
    await db.update(schema.users).set({ passwordHash: await hashPassword(pw), failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, userId));
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
    await audit(user.id, "user.password_reset", "user", userId);
    return { message: "تم تعيين كلمة المرور الجديدة" };
  }, "/admin");
}

/** ربط ولي الأمر بحساب مستخدم (إنشاؤه إن لم يوجد) لتمكينه من المتابعة */
export async function linkGuardianAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    if (!access.isPlatform("members.manage")) throw new ForbiddenError();
    const guardianId = req(fd, "guardianId", "ولي الأمر");
    const [g] = await db.select().from(schema.guardians).where(eq(schema.guardians.id, guardianId));
    if (!g) throw new AppError("غير موجود");
    const email = req(fd, "email", "بريد ولي الأمر");
    let [gu] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email.toLowerCase()}`);
    if (!gu) {
      const pw = req(fd, "password", "كلمة مرور مؤقتة"); const p = passwordProblem(pw); if (p) throw new AppError(p);
      [gu] = await db.insert(schema.users).values({ email, fullName: g.fullName, phone: g.phone, passwordHash: await hashPassword(pw) }).returning();
      await db.insert(schema.memberProfiles).values({ userId: gu.id, showInLeaderboard: false });
    }
    const [role] = await db.select().from(schema.roles).where(eq(schema.roles.key, "guardian"));
    if (role) await db.insert(schema.userRoles).values({ userId: gu.id, roleId: role.id, scopeType: "platform" }).onConflictDoNothing();
    await db.update(schema.guardians).set({ guardianUserId: gu.id, email }).where(eq(schema.guardians.id, guardianId));
    await audit(user.id, "guardian.link", "guardian", guardianId, { guardianUserId: gu.id });
    return { message: "تم ربط حساب ولي الأمر" };
  }, "/admin");
}

export async function adjustPoints(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("gamification.manage");
    const userId = req(fd, "userId", "العضو"), points = int(fd, "points");
    if (!points) throw new AppError("أدخل عدد النقاط");
    await manualPoints(userId, points, req(fd, "reason", "السبب"));
    await notify([userId], { title: points > 0 ? `حصلت على ${points} نقطة` : `تم تعديل نقاطك`, body: str(fd, "reason") ?? undefined, link: "/app/achievements", kind: "points" });
    await audit(user.id, "points.manual", "user", userId, { points });
    return { message: "تم تعديل النقاط" };
  }, "/admin");
}

export async function awardBadge(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("gamification.manage");
    const userId = req(fd, "userId", "العضو"), badgeId = req(fd, "badgeId", "الشارة");
    const r = await db.insert(schema.userBadges).values({ userId, badgeId, awardedBy: user.id }).onConflictDoNothing().returning();
    if (!r.length) throw new AppError("العضو يملك هذه الشارة مسبقاً");
    const [b] = await db.select().from(schema.badges).where(eq(schema.badges.id, badgeId));
    await notify([userId], { title: `حصلت على شارة «${b.name}» 🎉`, link: "/app/achievements", kind: "badge" });
    await audit(user.id, "badge.award", "user", userId, { badgeId });
    return { message: "تم منح الشارة" };
  }, "/admin");
}

export async function verifyAchievement(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("gamification.manage");
    const id = req(fd, "id", "الإنجاز"), status = req(fd, "status", "الحالة");
    const [a] = await db.update(schema.achievements).set({ status, verifiedBy: user.id }).where(eq(schema.achievements.id, id)).returning();
    if (status === "verified") { await awardPoints(a.userId, "achievement_verified", { type: "achievement", id }); await evaluateBadges(a.userId); }
    await notify([a.userId], { title: status === "verified" ? `تم توثيق إنجازك «${a.title}»` : `تعذر توثيق إنجازك «${a.title}»`, link: "/app/achievements?tab=record", kind: "achievement" });
    await audit(user.id, "achievement.verify", "achievement", id, { status });
    return { message: "تم التحديث" };
  }, "/admin");
}

// ───────────── المشرفون والأدوار ─────────────
export async function createStaffUser(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    if (!access.isPlatform("staff.manage")) throw new ForbiddenError();
    const email = req(fd, "email", "البريد"), pw = req(fd, "password", "كلمة المرور");
    const p = passwordProblem(pw); if (p) throw new AppError(p);
    const [dup] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email.toLowerCase()}`);
    if (dup) throw new AppError("البريد مسجل مسبقاً — أسند الدور للمستخدم الموجود بدلاً من ذلك");
    const [u] = await db.insert(schema.users).values({ email, fullName: req(fd, "fullName", "الاسم"), phone: str(fd, "phone"), passwordHash: await hashPassword(pw) }).returning();
    await db.insert(schema.memberProfiles).values({ userId: u.id, showInLeaderboard: false });
    await audit(user.id, "staff.create", "user", u.id);
    return { message: "تم إنشاء الحساب — أسند له دوراً الآن", redirect: `/admin/members/${u.id}?tab=roles` };
  }, "/admin");
}

export async function grantRole(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    const userId = req(fd, "userId", "المستخدم"), roleId = req(fd, "roleId", "الدور");
    const scopeType = (str(fd, "scopeType") ?? "platform") as "platform" | "club" | "specialization" | "group" | "event";
    const scopeId = scopeType === "platform" ? null : req(fd, "scopeId", "النطاق");
    const [role] = await db.select().from(schema.roles).where(eq(schema.roles.id, roleId));
    if (!role) throw new AppError("الدور غير موجود");
    // إسناد أدوار على مستوى المنصة أو أدوار مدير النظام يتطلب صلاحية إدارة الأدوار
    if ((scopeType === "platform" && role.key !== "member" && role.key !== "guardian") || role.key === "system_admin") {
      if (!access.isPlatform("roles.manage")) throw new ForbiddenError("إسناد أدوار المنصة يتطلب صلاحية إدارة الأدوار");
    } else {
      const ctx = scopeType === "club" ? { clubId: scopeId } : scopeType === "specialization" ? { specializationId: scopeId } : scopeType === "group" ? { groupId: scopeId } : { eventId: scopeId };
      if (!access.can("staff.manage", ctx) && !access.isPlatform("roles.manage")) throw new ForbiddenError();
    }
    await db.insert(schema.userRoles).values({ userId, roleId, scopeType, scopeId, grantedBy: user.id }).onConflictDoNothing();
    await audit(user.id, "role.grant", "user", userId, { role: role.key, scopeType, scopeId });
    await notify([userId], { title: `أُسند إليك دور «${role.name}»`, link: "/admin", kind: "role" });
    return { message: "تم إسناد الدور" };
  }, "/admin");
}

export async function revokeRole(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    const id = req(fd, "id", "الإسناد");
    const [ur] = await db.select({ ur: schema.userRoles, key: schema.roles.key }).from(schema.userRoles).innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId)).where(eq(schema.userRoles.id, id));
    if (!ur) throw new AppError("غير موجود");
    if (ur.ur.scopeType === "platform" ? !access.isPlatform("roles.manage") : !access.isPlatform("staff.manage") && !access.isPlatform("roles.manage")) throw new ForbiddenError();
    if (ur.key === "system_admin") {
      const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.userRoles).where(eq(schema.userRoles.roleId, ur.ur.roleId));
      if ((c?.c ?? 0) <= 1) throw new AppError("لا يمكن إزالة آخر مدير نظام");
    }
    await db.delete(schema.userRoles).where(eq(schema.userRoles.id, id));
    await audit(user.id, "role.revoke", "user", ur.ur.userId, { role: ur.key });
    return { message: "تم سحب الدور" };
  }, "/admin");
}

export async function saveRole(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("roles.manage");
    const id = str(fd, "id");
    const perms = list(fd, "perms");
    const data = { name: req(fd, "name", "اسم الدور"), description: str(fd, "description"), defaultScope: (str(fd, "defaultScope") ?? "platform") as "platform" };
    let roleId = id;
    if (id) {
      const [r] = await db.select().from(schema.roles).where(eq(schema.roles.id, id));
      if (r.key === "system_admin") throw new AppError("صلاحيات مدير النظام ثابتة وكاملة");
      await db.update(schema.roles).set(data).where(eq(schema.roles.id, id));
    } else {
      const key = (str(fd, "key") ?? "role_" + Date.now().toString(36)).replace(/[^a-z0-9_]/gi, "_").toLowerCase();
      roleId = (await db.insert(schema.roles).values({ ...data, key }).returning())[0].id;
    }
    await db.delete(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, roleId!));
    if (perms.length) await db.insert(schema.rolePermissions).values(perms.map((p) => ({ roleId: roleId!, permissionKey: p })));
    await audit(user.id, id ? "role.update" : "role.create", "role", roleId, { perms });
    return { message: "تم حفظ الدور وصلاحياته" };
  }, "/admin");
}

export async function deleteRole(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("roles.manage");
    const id = req(fd, "id", "الدور");
    const [r] = await db.select().from(schema.roles).where(eq(schema.roles.id, id));
    if (r?.isSystem) throw new AppError("لا يمكن حذف الأدوار الأساسية، يمكنك تعديل صلاحياتها");
    await db.delete(schema.roles).where(eq(schema.roles.id, id));
    await audit(user.id, "role.delete", "role", id);
    return { message: "تم حذف الدور" };
  }, "/admin");
}

// ───────────── طلبات البيانات الشخصية ─────────────
export async function handleDataRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("privacy.manage");
    const id = req(fd, "id", "الطلب"), status = req(fd, "status", "الحالة");
    const [r] = await db.select().from(schema.dataRequests).where(eq(schema.dataRequests.id, id));
    if (!r) throw new AppError("غير موجود");
    if (r.type === "delete" && status === "completed" && bool(fd, "anonymize")) {
      // إخفاء الهوية بدلاً من الحذف الكامل للحفاظ على سلامة السجلات الإحصائية
      await db.update(schema.users).set({
        email: `deleted-${r.userId}@deleted.local`, fullName: "مستخدم محذوف", phone: null, avatarUrl: null, status: "deleted",
        passwordHash: "!", updatedAt: new Date(),
      }).where(eq(schema.users.id, r.userId));
      await db.update(schema.memberProfiles).set({ birthDate: null, city: null, bio: null, hobbies: null, skills: null, experience: null, goals: null, extra: {} }).where(eq(schema.memberProfiles.userId, r.userId));
      await db.delete(schema.guardians).where(eq(schema.guardians.memberUserId, r.userId));
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, r.userId));
      await db.update(schema.membershipApplications).set({ answers: {} }).where(eq(schema.membershipApplications.userId, r.userId));
      await db.update(schema.diagnosticResults).set({ answers: {} }).where(eq(schema.diagnosticResults.userId, r.userId));
    }
    await db.update(schema.dataRequests).set({ status, resolutionNote: str(fd, "note"), handledBy: user.id, resolvedAt: ["completed", "rejected"].includes(status) ? new Date() : null }).where(eq(schema.dataRequests.id, id));
    if (r.type !== "delete" || status !== "completed") await notify([r.userId], { title: "تحديث على طلب بياناتك", body: str(fd, "note") ?? undefined, link: "/app/profile", kind: "privacy" });
    await audit(user.id, "privacy.handle", "data_request", id, { status, type: r.type });
    return { message: "تم تحديث الطلب" };
  }, "/admin");
}

/** تصنيف العضو (موهوب/واعد) ونقله بين المجتمعين بقرار إداري موثق */
export async function classifyMemberAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("members.classify");
    const { classifyMember } = await import("@/server/services/structure");
    const cls = str(fd, "classification");
    await classifyMember(user.id, req(fd, "userId", "العضو"), {
      classification: cls === "none" ? null : cls, toClubId: str(fd, "toClubId"), reason: req(fd, "reason", "سبب القرار"),
    });
    return { message: "تم توثيق القرار وتحديث العضوية" };
  }, ["/admin", "/app"]);
}
