/**
 * بيانات أولية قابلة للتعديل بالكامل من لوحة الإدارة.
 * أي عنصر هنا (أندية، مجالات، أنواع، أسئلة، قواعد) هو مجرد نقطة بداية وليس ثابتاً في الشفرة.
 * التنفيذ آمن للتكرار: لا يعيد إنشاء ما هو موجود.
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, schema, pool } from "./index";
import { PERMISSIONS, DEFAULT_ROLES, ALL_PERMISSIONS } from "../permissions";

async function main() {
  // الصلاحيات (مزامنة مع الفهرس)
  for (const [key, v] of Object.entries(PERMISSIONS)) {
    await db.insert(schema.permissions).values({ key, name: v.name, groupName: v.group })
      .onConflictDoUpdate({ target: schema.permissions.key, set: { name: v.name, groupName: v.group } });
  }
  // الأدوار الأساسية
  const roleIds: Record<string, string> = {};
  for (const r of DEFAULT_ROLES) {
    let [row] = await db.select().from(schema.roles).where(eq(schema.roles.key, r.key));
    if (!row) {
      [row] = await db.insert(schema.roles).values({ key: r.key, name: r.name, description: r.description, defaultScope: r.scope, isSystem: true }).returning();
      const perms = r.permissions === "*" ? ALL_PERMISSIONS : r.permissions;
      if (perms.length) await db.insert(schema.rolePermissions).values(perms.map((p) => ({ roleId: row.id, permissionKey: p })));
    }
    roleIds[r.key] = row.id;
  }
  // مدير النظام يحصل دائماً على كل الصلاحيات الجديدة
  await db.insert(schema.rolePermissions).values(ALL_PERMISSIONS.map((p) => ({ roleId: roleIds.system_admin, permissionKey: p }))).onConflictDoNothing();

  const already = await db.select().from(schema.clubs).limit(1);
  if (already.length) { console.log("✓ permissions synced (seed data already present)"); await pool.end(); return; }

  // الاهتمامات (أبعاد التشخيص)
  const interestNames: [string, string, string][] = [
    ["البرمجة وتطوير التطبيقات", "التقنية", "code"], ["الذكاء الاصطناعي", "التقنية", "cpu"], ["الروبوت والإلكترونيات", "التقنية", "bot"],
    ["التجارب العلمية", "العلوم", "flask-conical"], ["البحث العلمي", "العلوم", "microscope"], ["الرياضيات والألغاز", "الرياضيات", "sigma"],
    ["التفكير المنطقي", "الرياضيات", "brain"], ["الابتكار والاختراع", "الابتكار", "lightbulb"], ["التصميم والرسم", "الفنون", "palette"],
    ["الكتابة والإلقاء", "الفنون", "pen-line"], ["القيادة والعمل الجماعي", "القيادة", "users"], ["ريادة الأعمال", "القيادة", "rocket"],
  ];
  const interests = await db.insert(schema.interests).values(interestNames.map(([name, category, icon], i) => ({ name, category, icon, sortOrder: i }))).returning();
  const I = (n: string) => interests.find((x) => x.name === n)!.id;

  await db.insert(schema.ageGroups).values([
    { name: "الأطفال", minAge: 6, maxAge: 11, sortOrder: 1 }, { name: "الناشئة", minAge: 12, maxAge: 15, sortOrder: 2 },
    { name: "الشباب", minAge: 16, maxAge: 24, sortOrder: 3 }, { name: "البالغون", minAge: 25, maxAge: null, sortOrder: 4 },
  ]);

  // المجتمعات والأندية — أمثلة أولية
  const [general] = await db.insert(schema.clubs).values({
    kind: "community", slug: "general", name: "المجتمع العام", color: "#0EA5E9", admissionMethod: "open",
    description: "المجتمع المفتوح لجميع أعضاء كيان موهبة للاطلاع على الفعاليات العامة والمشاركة في النقاشات.",
    goals: "نشر ثقافة الموهبة والإبداع، وإتاحة الفرص الإثرائية للجميع.", sortOrder: 1,
  }).returning();
  const [promising] = await db.insert(schema.clubs).values({
    kind: "community", slug: "promising", name: "مجتمع الواعدين بالموهبة", color: "#8B5CF6", admissionMethod: "diagnostic",
    description: "مجتمع للمشاركين الذين أظهروا مؤشرات واعدة، يقدّم لهم برامج استكشاف وتوجيه.",
    goals: "تنمية الاهتمامات المبكرة وتهيئة الأعضاء للانضمام إلى النادي.", sortOrder: 2,
  }).returning();
  const [club] = await db.insert(schema.clubs).values({
    kind: "club", slug: "kayan-club", name: "نادي كيان موهبة", color: "#0E7490", admissionMethod: "approval",
    description: "النادي التخصصي لرعاية الموهوبين عبر مجالات تخصصية ومجموعات عمل وفعاليات نوعية.",
    goals: "اكتشاف المواهب وتنميتها ورعايتها وتحويلها إلى إنجازات ومشروعات ذات أثر.",
    membershipConditions: "اجتياز المراجعة والاختبار التشخيصي، والالتزام بميثاق النادي.", minAge: 10, foundedAt: "2026-01-01", sortOrder: 3,
  }).returning();
  for (const c of [general, promising, club]) await db.insert(schema.clubSettings).values({ clubId: c.id, moderatePosts: c.id === general.id, maxSpecializationsPerMember: c.id === club.id ? 2 : null });
  await db.insert(schema.clubInterests).values(interests.map((i) => ({ clubId: club.id, interestId: i.id })));
  await db.insert(schema.clubInterests).values([I("الابتكار والاختراع"), I("التجارب العلمية"), I("التصميم والرسم")].map((interestId) => ({ clubId: promising.id, interestId })));

  const specsDef: [string, string, string, string[]][] = [
    ["التقنية والذكاء الاصطناعي", "#2563EB", "cpu", ["البرمجة وتطوير التطبيقات", "الذكاء الاصطناعي", "الروبوت والإلكترونيات"]],
    ["العلوم والبحث العلمي", "#059669", "microscope", ["التجارب العلمية", "البحث العلمي"]],
    ["الابتكار والإبداع", "#F59E0B", "lightbulb", ["الابتكار والاختراع", "التصميم والرسم"]],
    ["الرياضيات والتفكير", "#7C3AED", "sigma", ["الرياضيات والألغاز", "التفكير المنطقي"]],
    ["القيادة وريادة الأعمال", "#DC2626", "rocket", ["القيادة والعمل الجماعي", "ريادة الأعمال", "الكتابة والإلقاء"]],
  ];
  const specs = [];
  for (const [i, [name, color, icon, ints]] of specsDef.entries()) {
    const [s] = await db.insert(schema.specializations).values({ clubId: club.id, name, color, icon, sortOrder: i, description: `مجموعة اهتمام في مجتمع كيان موهبة تجمع المهتمين بـ${name}.`, goals: "بناء المهارات، وتنفيذ المشروعات، والمشاركة في المسابقات." }).returning();
    await db.insert(schema.specializationInterests).values(ints.map((n) => ({ specializationId: s.id, interestId: I(n) })));
    specs.push(s);
  }

  // حالات طلب العضوية (قابلة للإدارة)
  await db.insert(schema.applicationStatuses).values([
    { key: "new", name: "طلب جديد", color: "#0EA5E9", outcome: "pending", isInitial: true, sortOrder: 1 },
    { key: "under_review", name: "قيد المراجعة", color: "#6366F1", outcome: "pending", sortOrder: 2 },
    { key: "awaiting_diagnostic", name: "بانتظار الاختبار التشخيصي", color: "#8B5CF6", outcome: "pending", sortOrder: 3 },
    { key: "accepted_club", name: "مقبول في النادي", color: "#059669", outcome: "accept", defaultClubId: club.id, sortOrder: 4 },
    { key: "accepted_promising", name: "مقبول في مجتمع الواعدين", color: "#10B981", outcome: "accept", defaultClubId: promising.id, sortOrder: 5 },
    { key: "accepted_general", name: "مقبول في المجتمع العام", color: "#14B8A6", outcome: "accept", defaultClubId: general.id, sortOrder: 6 },
    { key: "incomplete", name: "بانتظار استكمال البيانات", color: "#F59E0B", outcome: "pending", sortOrder: 7 },
    { key: "waitlist", name: "قائمة الانتظار", color: "#94A3B8", outcome: "pending", sortOrder: 8 },
    { key: "rejected", name: "مرفوض", color: "#DC2626", outcome: "reject", sortOrder: 9 },
  ]);

  // حقول نموذج الانضمام الديناميكي
  const F = (key: string, label: string, type: string, section: string, sortOrder: number, extra: Partial<typeof schema.formFields.$inferInsert> = {}) =>
    ({ formKey: "application", key, label, type, section, sortOrder, isCore: true, ...extra });
  await db.insert(schema.formFields).values([
    F("full_name", "الاسم الكامل", "text", "البيانات الشخصية", 1, { required: true }),
    F("birth_date", "تاريخ الميلاد", "date", "البيانات الشخصية", 2, { required: true }),
    F("gender", "الجنس", "radio", "البيانات الشخصية", 3, { required: true, options: ["ذكر", "أنثى"] }),
    F("city", "المدينة", "text", "البيانات الشخصية", 4, { required: true }),
    F("email", "البريد الإلكتروني", "email", "بيانات التواصل", 5, { required: true }),
    F("phone", "رقم الجوال", "tel", "بيانات التواصل", 6, { required: true }),
    F("education_level", "المرحلة الدراسية أو المؤهل", "select", "التعليم والاهتمامات", 7, { required: true, options: ["الابتدائية", "المتوسطة", "الثانوية", "جامعي", "دراسات عليا", "أخرى"] }),
    F("interests", "الهوايات والاهتمامات", "interests", "التعليم والاهتمامات", 8, { helpText: "اختر ما يستهويك" }),
    F("hobbies", "هوايات أخرى", "textarea", "التعليم والاهتمامات", 9),
    F("skills", "المهارات التي تمتلكها", "textarea", "التعليم والاهتمامات", 10),
    F("explore_interests", "المجالات التي ترغب في استكشافها", "interests", "التعليم والاهتمامات", 11),
    F("experience", "الخبرات والمشاركات السابقة", "textarea", "الخبرات والأهداف", 12),
    F("goals", "أهدافك من الانضمام", "textarea", "الخبرات والأهداف", 13, { required: true }),
    { formKey: "application", key: "how_heard", label: "كيف عرفت عن النادي؟", type: "select", section: "الخبرات والأهداف", sortOrder: 14, options: ["المدرسة", "وسائل التواصل", "صديق", "فعالية سابقة", "أخرى"] },
  ]);

  // أنواع الفعاليات والمكونات
  const types = await db.insert(schema.eventTypes).values([
    ["محاضرة", "presentation", "#0E7490", "single"], ["ورشة عمل", "hammer", "#2563EB", "single"], ["جلسة حوارية", "messages-square", "#7C3AED", "single"],
    ["لقاء", "users", "#0EA5E9", "single"], ["برنامج تدريبي", "graduation-cap", "#059669", "extended"], ["برنامج إثرائي", "sparkles", "#10B981", "extended"],
    ["تحدٍّ أو مسابقة", "trophy", "#F59E0B", "single"], ["ملتقى", "tent", "#DC2626", "composite"], ["مؤتمر", "mic", "#BE123C", "composite"],
    ["معرض", "image", "#EA580C", "single"], ["هاكاثون", "code", "#4F46E5", "composite"],
  ].map(([name, icon, color, defaultStructure], i) => ({ name, icon, color, defaultStructure, sortOrder: i }))).returning();
  await db.insert(schema.componentTypes).values(["محاضرة", "ورشة", "لقاء", "جلسة", "نشاط تطبيقي", "تحدٍّ", "عرض مشروع", "معرض"].map((name, i) => ({ name, sortOrder: i })));

  // قواعد النقاط والمستويات والشارات
  await db.insert(schema.pointRules).values([
    { action: "application_accepted", name: "قبول العضوية", points: 50 },
    { action: "diagnostic_completed", name: "إكمال الاختبار التشخيصي", points: 30 },
    { action: "event_attended", name: "حضور مكون فعالية", points: 20 },
    { action: "certificate_earned", name: "الحصول على شهادة", points: 40 },
    { action: "post_created", name: "نشر مشاركة", points: 5, dailyCap: 5 },
    { action: "comment_created", name: "التعليق", points: 2, dailyCap: 10 },
    { action: "project_created", name: "إضافة مشروع", points: 25 },
    { action: "assignment_submitted", name: "تسليم تكليف", points: 15 },
    { action: "achievement_verified", name: "توثيق إنجاز", points: 60 },
  ]);
  await db.insert(schema.levels).values([
    { name: "مستكشف", minPoints: 0, color: "#94A3B8" }, { name: "متعلّم", minPoints: 100, color: "#0EA5E9" },
    { name: "مبادر", minPoints: 300, color: "#14B8A6" }, { name: "مبدع", minPoints: 700, color: "#6366F1" }, { name: "ملهم", minPoints: 1500, color: "#F59E0B" },
  ]);
  await db.insert(schema.badges).values([
    { name: "الخطوة الأولى", description: "حضور أول فعالية", icon: "footprints", color: "#0EA5E9", rule: { metric: "events_attended", min: 1 } },
    { name: "المواظب", description: "حضور 5 فعاليات", icon: "calendar-check", color: "#059669", rule: { metric: "events_attended", min: 5 } },
    { name: "صوت المجتمع", description: "نشر 10 مشاركات", icon: "message-circle", color: "#6366F1", rule: { metric: "posts", min: 10 } },
    { name: "صانع المشروعات", description: "إضافة أول مشروع", icon: "rocket", color: "#F59E0B", rule: { metric: "projects", min: 1 } },
    { name: "المئوية", description: "جمع 100 نقطة", icon: "star", color: "#EAB308", rule: { metric: "points", min: 100 } },
    { name: "سفير كيان", description: "تمنحها الإدارة للأعضاء المتميزين", icon: "crown", color: "#DC2626", rule: { metric: "manual" } },
  ]);

  // اختبار تشخيصي افتراضي بأنواع أسئلة متعددة
  const [test] = await db.insert(schema.diagnosticTests).values({
    title: "استكشاف الميول والاهتمامات", isDefault: true,
    description: "أداة مساعدة لفهم اهتماماتك وتوجيهك للمجالات المناسبة. ليست حكماً نهائياً على الموهبة.",
    instructions: "لا توجد إجابات صحيحة أو خاطئة. أجب بما يعبّر عنك فعلاً.",
  }).returning();
  let order = 0;
  const mcq = async (type: "mcq" | "scenario" | "multi", text: string, opts: [string, [string, number][]][]) => {
    const [q] = await db.insert(schema.diagnosticQuestions).values({ testId: test.id, type, text, sortOrder: order++ }).returning();
    for (const [oi, [otext, ws]] of opts.entries()) {
      const [o] = await db.insert(schema.diagnosticOptions).values({ questionId: q.id, text: otext, sortOrder: oi }).returning();
      if (ws.length) await db.insert(schema.diagnosticWeights).values(ws.map(([n, w]) => ({ questionId: q.id, optionId: o.id, interestId: I(n), weight: w })));
    }
  };
  const scale = async (text: string, ws: [string, number][]) => {
    const [q] = await db.insert(schema.diagnosticQuestions).values({ testId: test.id, type: "scale", text, scaleMax: 5, sortOrder: order++ }).returning();
    await db.insert(schema.diagnosticWeights).values(ws.map(([n, w]) => ({ questionId: q.id, interestId: I(n), weight: w })));
  };
  await mcq("mcq", "في وقت فراغك، أي نشاط تفضّل؟", [
    ["برمجة لعبة أو تطبيق بسيط", [["البرمجة وتطوير التطبيقات", 3], ["الذكاء الاصطناعي", 1]]],
    ["إجراء تجربة علمية في المنزل", [["التجارب العلمية", 3], ["البحث العلمي", 1]]],
    ["حل الألغاز والمسائل الصعبة", [["الرياضيات والألغاز", 3], ["التفكير المنطقي", 2]]],
    ["الرسم أو تصميم شيء جديد", [["التصميم والرسم", 3], ["الابتكار والاختراع", 1]]],
    ["تنظيم نشاط مع الأصدقاء", [["القيادة والعمل الجماعي", 3], ["ريادة الأعمال", 1]]],
  ]);
  await mcq("scenario", "طُلب من فريقك حل مشكلة ازدحام المقصف المدرسي. ما أول ما تفعله؟", [
    ["أجمع بيانات عن أوقات الازدحام وأحللها", [["البحث العلمي", 2], ["التفكير المنطقي", 2], ["الذكاء الاصطناعي", 1]]],
    ["أصمم تطبيقاً للطلب المسبق", [["البرمجة وتطوير التطبيقات", 3], ["الابتكار والاختراع", 1]]],
    ["أقترح فكرة مبتكرة لإعادة تصميم المكان", [["الابتكار والاختراع", 3], ["التصميم والرسم", 2]]],
    ["أوزع المهام على الفريق وأتابع التنفيذ", [["القيادة والعمل الجماعي", 3]]],
    ["أعرض الفكرة على الإدارة بأسلوب مقنع", [["الكتابة والإلقاء", 3], ["ريادة الأعمال", 2]]],
  ]);
  await mcq("multi", "أي المواضيع التالية تحب أن تتعلم عنها أكثر؟ (يمكنك اختيار أكثر من إجابة)", [
    ["كيف تفكر الآلات وتتعلم", [["الذكاء الاصطناعي", 3]]], ["بناء الروبوتات", [["الروبوت والإلكترونيات", 3]]],
    ["الفضاء والكيمياء والأحياء", [["التجارب العلمية", 2], ["البحث العلمي", 2]]], ["إطلاق مشروع تجاري صغير", [["ريادة الأعمال", 3]]],
    ["الكتابة الإبداعية والخطابة", [["الكتابة والإلقاء", 3]]], ["الأنماط والأعداد", [["الرياضيات والألغاز", 3]]],
  ]);
  await scale("أستمتع بتفكيك الأجهزة لمعرفة طريقة عملها", [["الروبوت والإلكترونيات", 3], ["الابتكار والاختراع", 1]]);
  await scale("أحب البحث عن إجابات لأسئلتي في الكتب والمصادر", [["البحث العلمي", 3]]);
  await scale("أشعر بالحماس عند قيادة فريق لتحقيق هدف", [["القيادة والعمل الجماعي", 3], ["ريادة الأعمال", 1]]);
  await scale("أستمتع بالمسائل التي تحتاج تفكيراً عميقاً", [["التفكير المنطقي", 3], ["الرياضيات والألغاز", 2]]);
  await scale("أرغب في تجربة أشياء جديدة لم أجربها من قبل (الرغبة في الاستكشاف)", [["الابتكار والاختراع", 2], ["التجارب العلمية", 1], ["التصميم والرسم", 1]]);

  // مدير النظام الأولي
  const email = process.env.SEED_ADMIN_EMAIL ?? "admin@kayan.local";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!2026";
  const [admin] = await db.insert(schema.users).values({ email, fullName: "مدير النظام", passwordHash: await bcrypt.hash(password, 11) }).returning();
  await db.insert(schema.memberProfiles).values({ userId: admin.id, showInLeaderboard: false });
  await db.insert(schema.userRoles).values({ userId: admin.id, roleId: roleIds.system_admin, scopeType: "platform" });

  // مثال فعالية مفتوحة للجميع (مسودة حتى تنشرها الإدارة)
  const [ev] = await db.insert(schema.events).values({
    title: "لقاء التعريف بنادي كيان موهبة", summary: "لقاء افتتاحي للتعريف بالنادي ومجالاته", typeId: types.find((t) => t.name === "لقاء")!.id,
    structure: "single", status: "draft", onlineUrl: "", createdBy: admin.id,
  }).returning();
  await db.insert(schema.eventComponents).values({ eventId: ev.id, title: ev.title });
  await db.insert(schema.eventTargets).values({ eventId: ev.id, targetType: "all" });

  console.log(`✓ seed complete — admin: ${email}`);
  console.log(`  specializations: ${specs.length}, interests: ${interests.length}`);
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
