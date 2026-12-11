import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { hashPassword } from "../auth";
import { audit } from "../audit";
import { notify } from "./notifications";
import { awardPoints } from "./gamification";
import { getSettings } from "./settings";
import { ageFrom } from "@/lib/utils";
import { checkAudience } from "./eligibility";

/** الحقول الأساسية التي تُحفظ في أعمدة الملف الشخصي؛ أي حقل ديناميكي آخر يُحفظ في extra وفي إجابات الطلب */
export const CORE_PROFILE_KEYS = ["full_name", "birth_date", "gender", "city", "email", "phone", "education_level", "hobbies", "skills", "explore_interests", "interests", "experience", "goals"] as const;

export type ApplicationInput = {
  fullName: string; email: string; phone?: string; password: string;
  birthDate: string; gender: "male" | "female"; city?: string; educationLevel?: string;
  hobbies?: string; skills?: string; experience?: string; goals?: string;
  interestIds: string[]; exploreInterestIds: string[];
  guardian?: { fullName: string; relation?: string; phone?: string; email?: string; consent: boolean } | null;
  requestedClubId?: string | null;
  answers: Record<string, unknown>;
  acceptTerms: boolean; acceptPrivacy: boolean;
};

export class AppError extends Error {}

export async function submitApplication(input: ApplicationInput) {
  const s = await getSettings();
  if (!s.registration_open) throw new AppError("التسجيل مغلق حالياً");
  if (!input.acceptTerms || !input.acceptPrivacy) throw new AppError("يجب الموافقة على الشروط وسياسة الخصوصية");
  const age = ageFrom(input.birthDate);
  if (age == null || age < 0 || age > 120) throw new AppError("تاريخ الميلاد غير صحيح");
  if (age < Number(s.min_registration_age)) throw new AppError(`الحد الأدنى للتسجيل ${s.min_registration_age} سنوات`);
  const needsGuardian = age < Number(s.guardian_required_under);
  if (needsGuardian) {
    if (!input.guardian?.fullName || !input.guardian.phone) throw new AppError("بيانات ولي الأمر مطلوبة لمن هم دون " + s.guardian_required_under + " سنة");
    if (!input.guardian.consent) throw new AppError("موافقة ولي الأمر مطلوبة");
  }
  const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(sql`lower(${schema.users.email}) = ${input.email.trim().toLowerCase()}`);
  if (exists) throw new AppError("البريد الإلكتروني مسجل مسبقاً، يمكنك تسجيل الدخول");

  const [initial] = await db.select().from(schema.applicationStatuses).where(eq(schema.applicationStatuses.isInitial, true)).limit(1);
  if (!initial) throw new AppError("لم تُهيأ حالات الطلبات بعد");
  const [memberRole] = await db.select().from(schema.roles).where(eq(schema.roles.key, "member"));
  const passwordHash = await hashPassword(input.password);

  const result = await db.transaction(async (tx) => {
    const [user] = await tx.insert(schema.users).values({
      email: input.email.trim(), phone: input.phone, passwordHash, fullName: input.fullName.trim(),
    }).returning();
    await tx.insert(schema.memberProfiles).values({
      userId: user.id, birthDate: input.birthDate, gender: input.gender, city: input.city, educationLevel: input.educationLevel,
      hobbies: input.hobbies, skills: input.skills, experience: input.experience, goals: input.goals, extra: input.answers,
      showInLeaderboard: !needsGuardian ? true : false,
    });
    const ints = [
      ...input.interestIds.map((interestId) => ({ userId: user.id, interestId, kind: "interest" })),
      ...input.exploreInterestIds.map((interestId) => ({ userId: user.id, interestId, kind: "explore" })),
    ];
    if (ints.length) await tx.insert(schema.memberInterests).values(ints).onConflictDoNothing();
    if (input.guardian && (needsGuardian || input.guardian.fullName)) {
      await tx.insert(schema.guardians).values({
        memberUserId: user.id, fullName: input.guardian.fullName, relation: input.guardian.relation,
        phone: input.guardian.phone, email: input.guardian.email, consentGiven: !!input.guardian.consent,
        consentAt: input.guardian.consent ? new Date() : null,
      });
    }
    await tx.insert(schema.consents).values([
      { userId: user.id, kind: "terms", version: String(s.terms_version) },
      { userId: user.id, kind: "privacy", version: String(s.terms_version) },
      ...(needsGuardian ? [{ userId: user.id, kind: "guardian", version: String(s.terms_version), givenBy: "guardian" }] : []),
    ]);
    if (memberRole) await tx.insert(schema.userRoles).values({ userId: user.id, roleId: memberRole.id, scopeType: "platform" });
    const [app] = await tx.insert(schema.membershipApplications).values({
      userId: user.id, statusKey: initial.key, requestedClubId: input.requestedClubId || null,
      answers: { ...input.answers, interests: input.interestIds, explore_interests: input.exploreInterestIds },
    }).returning();
    await tx.insert(schema.applicationHistory).values({ applicationId: app.id, toStatus: initial.key, actorId: user.id, note: "تقديم الطلب" });
    return { user, app };
  });

  await audit(result.user.id, "application.submit", "membership_application", result.app.id);
  const reviewers = await db.execute<{ user_id: string }>(sql`
    select distinct ur.user_id from user_roles ur join role_permissions rp on rp.role_id = ur.role_id
    where rp.permission_key = 'applications.review' and ur.scope_type = 'platform'`);
  await notify(reviewers.rows.map((r) => r.user_id), {
    title: "طلب عضوية جديد", body: input.fullName, link: `/admin/applications/${result.app.id}`, kind: "application",
  });
  return result;
}

/** تغيير حالة الطلب وتوجيه المشارك. القبول ليس تلقائياً، ويتطلب قراراً من مراجع مخوّل. */
export async function changeApplicationStatus(opts: {
  applicationId: string; toStatus: string; targetClubId?: string | null; reason?: string | null; actorId: string;
  enforceAudience?: boolean;
}) {
  const [app] = await db.select().from(schema.membershipApplications).where(eq(schema.membershipApplications.id, opts.applicationId));
  if (!app) throw new AppError("الطلب غير موجود");
  const [status] = await db.select().from(schema.applicationStatuses).where(eq(schema.applicationStatuses.key, opts.toStatus));
  if (!status || !status.active) throw new AppError("الحالة غير صالحة");
  const targetClubId = opts.targetClubId || status.defaultClubId || null;
  if (status.outcome === "accept" && !targetClubId) throw new AppError("حدد الجهة التي سيوجه إليها المشارك");
  if (status.outcome === "reject" && !opts.reason?.trim()) throw new AppError("يرجى تسجيل سبب الرفض");

  let club: typeof schema.clubs.$inferSelect | undefined;
  if (status.outcome === "accept" && targetClubId) {
    [club] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, targetClubId));
    if (!club) throw new AppError("الجهة المحددة غير موجودة");
    if (opts.enforceAudience !== false) {
      const [profile] = await db.select().from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, app.userId));
      const chk = checkAudience(profile ?? null, { gender: club.targetGender, minAge: club.minAge, maxAge: club.maxAge });
      if (!chk.ok) throw new AppError(`المشارك لا يطابق الجمهور المستهدف لـ«${club.name}»: ${chk.reason}`);
    }
    if (club.capacity) {
      const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.memberships)
        .where(and(eq(schema.memberships.clubId, club.id), eq(schema.memberships.status, "active")));
      if ((c?.c ?? 0) >= club.capacity) throw new AppError(`اكتملت الطاقة الاستيعابية لـ«${club.name}» (${club.capacity})`);
    }
  }

  await db.transaction(async (tx) => {
    await tx.update(schema.membershipApplications).set({
      statusKey: status.key, targetClubId, decisionReason: opts.reason ?? null, reviewedBy: opts.actorId, reviewedAt: new Date(), updatedAt: new Date(),
    }).where(eq(schema.membershipApplications.id, app.id));
    await tx.insert(schema.applicationHistory).values({
      applicationId: app.id, fromStatus: app.statusKey, toStatus: status.key, targetClubId, note: opts.reason, actorId: opts.actorId,
    });
    if (status.outcome === "accept" && targetClubId) {
      await tx.insert(schema.memberships).values({ userId: app.userId, clubId: targetClubId, status: "active", applicationId: app.id })
        .onConflictDoUpdate({ target: [schema.memberships.userId, schema.memberships.clubId], set: { status: "active", applicationId: app.id } });
      // القبول في مجتمع ذي دور (الموهوبين/الواعدين) يحدد تصنيف العضو ويوثَّق في سجل العضوية
      if (club?.tier) {
        const [prof] = await tx.select({ c: schema.memberProfiles.classification }).from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, app.userId));
        await tx.update(schema.memberProfiles).set({ classification: club.tier }).where(eq(schema.memberProfiles.userId, app.userId));
        await tx.insert(schema.membershipChanges).values({ userId: app.userId, action: "join", toClubId: club.id, fromClassification: prof?.c ?? null, toClassification: club.tier, reason: opts.reason ?? `قبول طلب العضوية: ${status.name}`, decidedBy: opts.actorId });
      }
    }
  });

  await audit(opts.actorId, "application.status", "membership_application", app.id, { from: app.statusKey, to: status.key, targetClubId, reason: opts.reason });
  const body = status.outcome === "accept" && club ? `تم قبولك في «${club.name}». مرحباً بك!` : opts.reason ?? undefined;
  await notify([app.userId], { title: `تحديث طلب العضوية: ${status.name}`, body, link: "/app/application", kind: "application" });
  if (status.outcome === "accept") await awardPoints(app.userId, "application_accepted", { type: "application", id: app.id });
  return { status, club };
}
