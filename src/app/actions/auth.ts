"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { attemptLogin, destroySession, createSession, getCurrentUser, hashPassword, verifyPassword, passwordProblem } from "@/server/auth";
import { submitApplication, AppError, type ApplicationInput } from "@/server/services/applications";
import { getSettings } from "@/server/services/settings";
import { db, schema } from "@/server/db";
import { audit } from "@/server/audit";
import { run, str, req, list, bool, type ActionState } from "@/server/action";
import { getAccess } from "@/server/rbac";
import { homeFor } from "@/server/services/club-workspace";

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email"), password = str(fd, "password");
  if (!email || !password) return { error: "أدخل البريد الإلكتروني وكلمة المرور" };
  const r = await attemptLogin(email, password);
  if (!r.ok) return { error: r.error };
  await audit(r.userId, "auth.login", "user", r.userId);
  const next = str(fd, "next");
  // بلا وجهة محددة: كل مستخدم إلى مساحته الأساسية (الإدارة / ناديه / واجهة العضو)
  redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : await homeFor(await getAccess(r.userId)));
}

export async function logoutAction() {
  const u = await getCurrentUser();
  await destroySession();
  if (u) await audit(u.id, "auth.logout", "user", u.id);
  redirect("/login");
}

const GENDER_MAP: Record<string, "male" | "female"> = { "ذكر": "male", "أنثى": "female", male: "male", female: "female" };

export async function applyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const res = await run(async () => {
    const password = req(fd, "password", "كلمة المرور");
    const pwErr = passwordProblem(password);
    if (pwErr) throw new AppError(pwErr);
    if (password !== str(fd, "password_confirm")) throw new AppError("تأكيد كلمة المرور غير مطابق");
    const email = req(fd, "email", "البريد الإلكتروني");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError("البريد الإلكتروني غير صحيح");
    const gender = GENDER_MAP[req(fd, "gender", "الجنس")];
    if (!gender) throw new AppError("الجنس غير صحيح");

    // الحقول الديناميكية غير الأساسية تُحفظ كإجابات
    const fields = await db.select().from(schema.formFields).where(eq(schema.formFields.formKey, "application"));
    const answers: Record<string, unknown> = {};
    for (const f of fields.filter((f) => f.active)) {
      const v = f.type === "multiselect" || f.type === "interests" ? list(fd, f.key) : f.type === "checkbox" ? bool(fd, f.key) : str(fd, f.key);
      const empty = v === null || v === false || (Array.isArray(v) && v.length === 0);
      if (f.required && empty) throw new AppError(`الحقل «${f.label}» مطلوب`);
      if (!f.isCore) answers[f.key] = v;
    }
    const input: ApplicationInput = {
      fullName: req(fd, "full_name", "الاسم الكامل"), email, phone: str(fd, "phone") ?? undefined, password,
      birthDate: req(fd, "birth_date", "تاريخ الميلاد"), gender, city: str(fd, "city") ?? undefined,
      educationLevel: str(fd, "education_level") ?? undefined, hobbies: str(fd, "hobbies") ?? undefined, skills: str(fd, "skills") ?? undefined,
      experience: str(fd, "experience") ?? undefined, goals: str(fd, "goals") ?? undefined,
      interestIds: list(fd, "interests"), exploreInterestIds: list(fd, "explore_interests"),
      guardian: str(fd, "guardian_name") ? {
        fullName: str(fd, "guardian_name")!, relation: str(fd, "guardian_relation") ?? undefined, phone: str(fd, "guardian_phone") ?? undefined,
        email: str(fd, "guardian_email") ?? undefined, consent: bool(fd, "guardian_consent"),
      } : null,
      requestedClubId: str(fd, "requested_club_id"), answers,
      acceptTerms: bool(fd, "accept_terms"), acceptPrivacy: bool(fd, "accept_privacy"),
    };
    const { user } = await submitApplication(input);
    await createSession(user.id);
    const s = await getSettings();
    return { message: "تم إرسال طلبك بنجاح", redirect: s.require_diagnostic_after_apply ? "/app/diagnostic?welcome=1" : "/app?welcome=1" };
  }, "/");
  return res;
}

export async function changePasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const u = await getCurrentUser();
    if (!u) throw new AppError("يجب تسجيل الدخول");
    const current = req(fd, "current", "كلمة المرور الحالية"), next = req(fd, "next", "كلمة المرور الجديدة");
    if (!(await verifyPassword(current, u.passwordHash))) throw new AppError("كلمة المرور الحالية غير صحيحة");
    const p = passwordProblem(next); if (p) throw new AppError(p);
    await db.update(schema.users).set({ passwordHash: await hashPassword(next), updatedAt: new Date() }).where(eq(schema.users.id, u.id));
    // إنهاء الجلسات الأخرى
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, u.id));
    await createSession(u.id);
    await audit(u.id, "auth.password_change", "user", u.id);
    return { message: "تم تغيير كلمة المرور وإنهاء الجلسات الأخرى" };
  });
}
