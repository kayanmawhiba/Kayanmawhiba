"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { run, guard, authed, str, req, int, bool, list, type ActionState } from "@/server/action";
import { AppError } from "@/server/services/applications";
import { ForbiddenError } from "@/server/rbac";
import { audit } from "@/server/audit";
import { notify } from "@/server/services/notifications";
import { checkAudience } from "@/server/services/eligibility";
import { saveUpload } from "@/server/uploads";
import { slugify } from "@/lib/utils";

async function grantScopedRole(userId: string, roleKey: string, scopeType: "club" | "specialization" | "group", scopeId: string, by: string) {
  const [role] = await db.select().from(schema.roles).where(eq(schema.roles.key, roleKey));
  if (!role) return;
  await db.insert(schema.userRoles).values({ userId, roleId: role.id, scopeType, scopeId, grantedBy: by }).onConflictDoNothing();
}

// ───────────── الأندية ─────────────
export async function saveClub(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(fd, "id");
    const { user } = id ? await guard("clubs.manage", { clubId: id }) : await guard("clubs.manage", {});
    if (!id) { const { access } = await authed(); if (!access.isPlatform("clubs.manage")) throw new ForbiddenError("إنشاء الأندية لمديري المنصة"); }
    const minAge = int(fd, "minAge"), maxAge = int(fd, "maxAge");
    if (minAge != null && maxAge != null && minAge > maxAge) throw new AppError("العمر الأدنى أكبر من العمر الأعلى");
    const logo = await saveUpload(fd.get("logo") as File | null, { imagesOnly: true });
    const name = req(fd, "name", "اسم النادي");
    const data = {
      name, kind: str(fd, "kind") ?? "club", description: str(fd, "description"), goals: str(fd, "goals"), foundedAt: str(fd, "foundedAt"),
      active: bool(fd, "active"), color: str(fd, "color") ?? "#0E7490",
      targetGender: (str(fd, "targetGender") ?? "both") as "male" | "female" | "both", minAge, maxAge,
      membershipConditions: str(fd, "membershipConditions"), admissionMethod: str(fd, "admissionMethod") ?? "approval",
      capacity: int(fd, "capacity"), managerUserId: str(fd, "managerUserId"), visibility: str(fd, "visibility") ?? "public",
      registrationOpen: bool(fd, "registrationOpen"), sortOrder: int(fd, "sortOrder") ?? 0, ...(logo ? { logoUrl: logo.url } : {}), updatedAt: new Date(),
    };
    let clubId = id;
    if (id) await db.update(schema.clubs).set(data).where(eq(schema.clubs.id, id));
    else {
      let slug = slugify(str(fd, "slug") ?? name);
      const [dup] = await db.select().from(schema.clubs).where(eq(schema.clubs.slug, slug));
      if (dup) slug += "-" + Date.now().toString(36);
      const [c] = await db.insert(schema.clubs).values({ ...data, slug }).returning();
      clubId = c.id;
      await db.insert(schema.clubSettings).values({ clubId: c.id });
    }
    await db.update(schema.clubSettings).set({
      maxSpecializationsPerMember: int(fd, "maxSpecializationsPerMember"), specializationJoinPolicy: str(fd, "specializationJoinPolicy") ?? "approval",
      allowMemberPosts: bool(fd, "allowMemberPosts"), moderatePosts: bool(fd, "moderatePosts"), allowMultiClubMembership: bool(fd, "allowMultiClubMembership"),
    }).where(eq(schema.clubSettings.clubId, clubId!));
    await db.delete(schema.clubInterests).where(eq(schema.clubInterests.clubId, clubId!));
    const ints = list(fd, "interests");
    if (ints.length) await db.insert(schema.clubInterests).values(ints.map((interestId) => ({ clubId: clubId!, interestId })));
    if (data.managerUserId) await grantScopedRole(data.managerUserId, "club_manager", "club", clubId!, user.id);
    await audit(user.id, id ? "club.update" : "club.create", "club", clubId, { name });
    return { message: id ? "تم حفظ إعدادات النادي" : "تم إنشاء النادي", redirect: id ? undefined : `/admin/clubs/${clubId}` };
  }, "/admin");
}

export async function deleteClub(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = req(fd, "id", "النادي");
    const { user, access } = await authed();
    if (!access.isPlatform("clubs.manage")) throw new ForbiddenError();
    const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.memberships).where(eq(schema.memberships.clubId, id));
    if ((c?.c ?? 0) > 0) throw new AppError("لا يمكن حذف نادٍ له أعضاء؛ يمكنك إيقافه (غير نشط) بدلاً من ذلك");
    await db.delete(schema.clubs).where(eq(schema.clubs.id, id));
    await audit(user.id, "club.delete", "club", id);
    return { message: "تم حذف النادي", redirect: "/admin/clubs" };
  }, "/admin");
}

/** إدارة عضويات النادي: إضافة عضو، تغيير الحالة، إنهاء */
export async function setMembership(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const clubId = req(fd, "clubId", "النادي");
    const { user } = await guard("clubs.members", { clubId });
    const status = req(fd, "status", "الحالة");
    if (!["active", "pending", "waitlist", "suspended", "ended"].includes(status)) throw new AppError("حالة غير صالحة");
    let userId = str(fd, "userId");
    if (!userId) {
      const email = req(fd, "email", "البريد الإلكتروني");
      const [u] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email.toLowerCase()}`);
      if (!u) throw new AppError("لا يوجد مستخدم بهذا البريد");
      userId = u.id;
    }
    const [club] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubId));
    if (status === "active" && !bool(fd, "force")) {
      const [p] = await db.select().from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, userId));
      const chk = checkAudience(p ?? null, { gender: club.targetGender, minAge: club.minAge, maxAge: club.maxAge });
      if (!chk.ok) throw new AppError(`لا يطابق الجمهور المستهدف: ${chk.reason}`);
    }
    await db.insert(schema.memberships).values({ userId, clubId, status, notes: str(fd, "notes") })
      .onConflictDoUpdate({ target: [schema.memberships.userId, schema.memberships.clubId], set: { status, ...(str(fd, "notes") ? { notes: str(fd, "notes") } : {}) } });
    await audit(user.id, "membership.set", "club", clubId, { userId, status });
    if (status === "active") await notify([userId], { title: `تم تفعيل عضويتك في ${club.name}`, link: `/app/clubs/${clubId}`, kind: "membership" });
    return { message: "تم تحديث العضوية" };
  }, "/admin");
}

// ───────────── المجالات ─────────────
export async function saveSpecialization(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(fd, "id"), clubId = req(fd, "clubId", "النادي");
    const { user } = await guard("specializations.manage", id ? { specializationId: id, clubId } : { clubId });
    const img = await saveUpload(fd.get("image") as File | null, { imagesOnly: true });
    const data = {
      clubId, name: req(fd, "name", "اسم المجال"), description: str(fd, "description"), goals: str(fd, "goals"), color: str(fd, "color") ?? "#2563EB",
      icon: str(fd, "icon"), supervisorUserId: str(fd, "supervisorUserId"), joinConditions: str(fd, "joinConditions"),
      joinPolicy: str(fd, "joinPolicy"), capacity: int(fd, "capacity"), active: bool(fd, "active"), sortOrder: int(fd, "sortOrder") ?? 0,
      ...(img ? { imageUrl: img.url } : {}),
    };
    let specId = id;
    if (id) await db.update(schema.specializations).set(data).where(eq(schema.specializations.id, id));
    else specId = (await db.insert(schema.specializations).values(data).returning())[0].id;
    await db.delete(schema.specializationInterests).where(eq(schema.specializationInterests.specializationId, specId!));
    const ints = list(fd, "interests");
    if (ints.length) await db.insert(schema.specializationInterests).values(ints.map((interestId) => ({ specializationId: specId!, interestId })));
    if (data.supervisorUserId) await grantScopedRole(data.supervisorUserId, "specialization_supervisor", "specialization", specId!, user.id);
    await audit(user.id, id ? "specialization.update" : "specialization.create", "specialization", specId);
    return { message: "تم حفظ المجال", redirect: id ? undefined : `/admin/specializations/${specId}` };
  }, "/admin");
}

export async function deleteSpecialization(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = req(fd, "id", "المجال");
    const { user } = await guard("specializations.manage", { specializationId: id });
    await db.delete(schema.specializations).where(eq(schema.specializations.id, id));
    await audit(user.id, "specialization.delete", "specialization", id);
    return { message: "تم حذف المجال", redirect: "/admin/specializations" };
  }, "/admin");
}

export async function setSpecMember(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const specializationId = req(fd, "specializationId", "المجال");
    const { user } = await guard("specializations.manage", { specializationId });
    const status = req(fd, "status", "الحالة");
    let userId = str(fd, "userId");
    if (!userId) {
      const [u] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${req(fd, "email", "البريد").toLowerCase()}`);
      if (!u) throw new AppError("لا يوجد مستخدم بهذا البريد");
      userId = u.id;
    }
    const [spec] = await db.select().from(schema.specializations).where(eq(schema.specializations.id, specializationId));
    const [m] = await db.select().from(schema.memberships).where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.clubId, spec.clubId), eq(schema.memberships.status, "active")));
    if (!m && status === "active") throw new AppError("العضو ليس عضواً نشطاً في النادي التابع له المجال");
    await db.insert(schema.specializationMembers).values({ specializationId, userId, status })
      .onConflictDoUpdate({ target: [schema.specializationMembers.specializationId, schema.specializationMembers.userId], set: { status } });
    if (status === "active") await notify([userId], { title: `تم قبولك في مجال ${spec.name}`, link: `/app/specializations/${spec.id}`, kind: "membership" });
    await audit(user.id, "specialization_member.set", "specialization", specializationId, { userId, status });
    return { message: "تم التحديث" };
  }, "/admin");
}

// ───────────── المجموعات ─────────────
export async function saveGroup(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(fd, "id");
    const specIds = list(fd, "specIds"), clubIds = list(fd, "clubIds");
    if (!specIds.length && !clubIds.length) throw new AppError("اربط المجموعة بمجال أو نادٍ واحد على الأقل");
    const { user, access } = await authed();
    // يجب أن يملك المنشئ صلاحية إدارة المجموعات على كل نطاق مرتبط (المجموعات المشتركة تتطلب صلاحية على كل الأطراف)
    const specs = specIds.length ? await db.select().from(schema.specializations).where(inArray(schema.specializations.id, specIds)) : [];
    for (const s of specs) if (!access.can("groups.manage", { specializationId: s.id, clubId: s.clubId })) throw new ForbiddenError(`لا تملك صلاحية على مجال ${s.name}`);
    for (const c of clubIds) if (!access.can("groups.manage", { clubId: c })) throw new ForbiddenError("لا تملك صلاحية على أحد الأندية المحددة");
    if (id && !access.can("groups.manage", { groupId: id })) throw new ForbiddenError();
    const data = { name: req(fd, "name", "اسم المجموعة"), description: str(fd, "description"), goals: str(fd, "goals"), leaderUserId: str(fd, "leaderUserId"), active: bool(fd, "active"), discussionEnabled: bool(fd, "discussionEnabled") };
    let groupId = id;
    if (id) await db.update(schema.groups).set(data).where(eq(schema.groups.id, id));
    else groupId = (await db.insert(schema.groups).values({ ...data, createdBy: user.id }).returning())[0].id;
    await db.delete(schema.groupScopes).where(eq(schema.groupScopes.groupId, groupId!));
    await db.insert(schema.groupScopes).values([...specIds.map((s) => ({ groupId: groupId!, scopeType: "specialization", scopeId: s })), ...clubIds.map((c) => ({ groupId: groupId!, scopeType: "club", scopeId: c }))]);
    if (data.leaderUserId) {
      await db.insert(schema.groupMembers).values({ groupId: groupId!, userId: data.leaderUserId, role: "leader", status: "active" })
        .onConflictDoUpdate({ target: [schema.groupMembers.groupId, schema.groupMembers.userId], set: { role: "leader", status: "active" } });
      await grantScopedRole(data.leaderUserId, "group_leader", "group", groupId!, user.id);
    }
    await audit(user.id, id ? "group.update" : "group.create", "group", groupId);
    return { message: "تم حفظ المجموعة", redirect: id ? undefined : `/admin/groups/${groupId}` };
  }, "/admin");
}

export async function deleteGroup(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = req(fd, "id", "المجموعة");
    const { user } = await guard("groups.manage", { groupId: id });
    await db.delete(schema.groups).where(eq(schema.groups.id, id));
    await audit(user.id, "group.delete", "group", id);
    return { message: "تم الحذف", redirect: "/admin/groups" };
  }, "/admin");
}

export async function groupMembersAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const groupId = req(fd, "groupId", "المجموعة");
    const { user } = await guard("groups.manage", { groupId });
    const op = req(fd, "op", "العملية");
    const [g] = await db.select().from(schema.groups).where(eq(schema.groups.id, groupId));
    if (op === "remove") {
      await db.delete(schema.groupMembers).where(and(eq(schema.groupMembers.groupId, groupId), eq(schema.groupMembers.userId, req(fd, "userId", "العضو"))));
      return { message: "تمت الإزالة" };
    }
    const ids = list(fd, "userIds");
    if (!ids.length) throw new AppError("اختر عضواً واحداً على الأقل");
    const status = op === "invite" ? "invited" : "active";
    for (const userId of ids) {
      await db.insert(schema.groupMembers).values({ groupId, userId, status }).onConflictDoUpdate({ target: [schema.groupMembers.groupId, schema.groupMembers.userId], set: { status } });
    }
    await notify(ids, op === "invite" ? { title: `دعوة للانضمام إلى مجموعة «${g.name}»`, link: "/app/groups", kind: "invite" } : { title: `أُضفت إلى مجموعة «${g.name}»`, link: `/app/groups/${groupId}`, kind: "group" });
    await audit(user.id, `group.${op}`, "group", groupId, { count: ids.length });
    return { message: op === "invite" ? `تم إرسال ${ids.length} دعوة` : `تمت إضافة ${ids.length} عضو` };
  }, "/admin");
}
