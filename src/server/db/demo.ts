/**
 * بيانات تجريبية للتجربة والعرض فقط (حسابات @kayan.demo بكلمة مرور موحدة).
 * تُنشأ عبر خدمات النظام نفسها لتكون النقاط والشارات والإشعارات متسقة.
 * تشغيل: npx tsx src/server/db/demo.ts  (على قاعدة فيها البيانات الأولية)
 */
import "dotenv/config";
import { and, eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, schema, pool } from "./index";
import { submitApplication, changeApplicationStatus } from "../services/applications";
import { saveEvent, register, decideRegistration, markAttendance, issueCertificates } from "../services/events";
import { submitAttempt, loadTest } from "../services/diagnostics";
import { awardPoints, evaluateBadges } from "../services/gamification";
import { notify } from "../services/notifications";

const PASSWORD = "Demo@2026";
const NOW = new Date();
const day = 86400_000;
const at = (days: number, hour = 17, min = 0) => { const d = new Date(NOW.getTime() + days * day); d.setUTCHours(hour - 3, min, 0, 0); return d; };
const birth = (age: number, monthOffset = 3) => { const d = new Date(NOW); d.setUTCFullYear(d.getUTCFullYear() - age); d.setUTCMonth(d.getUTCMonth() - monthOffset); return d.toISOString().slice(0, 10); };

async function main() {
  const [exists] = await db.select({ id: schema.users.id }).from(schema.users).where(sql`email like '%@kayan.demo'`).limit(1);
  if (exists) { console.log("البيانات التجريبية موجودة مسبقاً"); await pool.end(); return; }
  const hash = await bcrypt.hash(PASSWORD, 11);
  const [admin] = await db.select().from(schema.users).where(eq(schema.users.email, "admin@kayan.local"));
  const roles = Object.fromEntries((await db.select().from(schema.roles)).map((r) => [r.key, r.id]));
  const interests = Object.fromEntries((await db.select().from(schema.interests)).map((i) => [i.name, i.id]));
  const I = (...names: string[]) => names.map((n) => { if (!interests[n]) throw new Error("interest " + n); return interests[n]; });
  const clubsBySlug = Object.fromEntries((await db.select().from(schema.clubs)).map((c) => [c.slug, c]));
  const specRows = await db.select().from(schema.specializations);
  const spec = (name: string) => specRows.find((s) => s.name === name)!;
  const eventType = Object.fromEntries((await db.select().from(schema.eventTypes)).map((t) => [t.name, t.id]));
  const compType = Object.fromEntries((await db.select().from(schema.componentTypes)).map((t) => [t.name, t.id]));
  const [test] = await db.select().from(schema.diagnosticTests).where(eq(schema.diagnosticTests.isDefault, true));
  const general = clubsBySlug["general"], promising = clubsBySlug["promising"], kayan = clubsBySlug["kayan-club"];

  const grant = (userId: string, role: string, scopeType: "platform" | "club" | "specialization" | "group" | "event" = "platform", scopeId: string | null = null) =>
    db.insert(schema.userRoles).values({ userId, roleId: roles[role], scopeType, scopeId, grantedBy: admin.id }).onConflictDoNothing();

  // ─────────── حسابات الطاقم ───────────
  async function staff(email: string, fullName: string, gender: "male" | "female", city: string, bio: string) {
    const [u] = await db.insert(schema.users).values({ email, fullName, passwordHash: hash, phone: "05" + Math.floor(10000000 + Math.random() * 89999999) }).returning();
    await db.insert(schema.memberProfiles).values({ userId: u.id, gender, city, birthDate: birth(38), bio, educationLevel: "ماجستير" });
    return u;
  }
  const platformMgr = await staff("platform.manager@kayan.demo", "أ. عبدالله الحربي", "male", "المدينة المنورة", "مدير المنصة");
  await grant(platformMgr.id, "platform_admin");
  const mgrClub = await staff("manager.club@kayan.demo", "أ. فهد العتيبي", "male", "الرياض", "مدير نادي كيان موهبة");
  const mgrGirls = await staff("manager.girls@kayan.demo", "أ. منيرة القحطاني", "female", "جدة", "مديرة نادي المبتكرات");
  const mgrBoys = await staff("manager.boys@kayan.demo", "أ. ناصر الشهري", "male", "الدمام", "مدير نادي الروّاد");
  const supAI = await staff("supervisor.ai@kayan.demo", "د. هيفاء الزهراني", "female", "الرياض", "مشرفة مجال التقنية والذكاء الاصطناعي");
  const supSci = await staff("supervisor.science@kayan.demo", "د. سلمان المطيري", "male", "المدينة المنورة", "مشرف مجال العلوم والبحث العلمي");
  const trainer = await staff("trainer@kayan.demo", "م. ريان الغامدي", "male", "جدة", "مدرب برمجة وذكاء اصطناعي");
  const trainerF = await staff("trainer.f@kayan.demo", "م. أمل السبيعي", "female", "الرياض", "مدربة تصميم وابتكار");
  const parent = await staff("parent@kayan.demo", "إبراهيم الدوسري", "male", "المدينة المنورة", "ولي أمر");
  await grant(parent.id, "guardian");

  // ─────────── الأندية الجديدة ───────────
  async function club(c: Partial<typeof schema.clubs.$inferInsert> & { slug: string; name: string }, interestNames: string[]) {
    const [row] = await db.insert(schema.clubs).values({ kind: "club", active: true, registrationOpen: true, visibility: "public", admissionMethod: "approval", foundedAt: "2026-09-01", ...c }).returning();
    await db.insert(schema.clubSettings).values({ clubId: row.id, specializationJoinPolicy: "approval", moderatePosts: false }).onConflictDoNothing();
    if (interestNames.length) await db.insert(schema.clubInterests).values(I(...interestNames).map((interestId) => ({ clubId: row.id, interestId })));
    return row;
  }
  const girls = await club({ slug: "innovators-girls", name: "نادي المبتكرات", color: "#0d9488", description: "نادٍ للطالبات الموهوبات المهتمات بالابتكار والتقنية والتصميم.", goals: "تمكين الطالبات من تحويل أفكارهن إلى نماذج ومشروعات حقيقية.", targetGender: "female", minAge: 12, maxAge: 18, capacity: 60, managerUserId: mgrGirls.id, membershipConditions: "طالبة في المرحلة المتوسطة أو الثانوية، واجتياز المقابلة.", sortOrder: 4 },
    ["الابتكار والاختراع", "التصميم والرسم", "البرمجة وتطوير التطبيقات", "الذكاء الاصطناعي"]);
  const boys = await club({ slug: "pioneers-boys", name: "نادي الروّاد", color: "#1d4ed8", description: "نادٍ للطلاب الموهوبين في العلوم والروبوت والقيادة.", goals: "بناء جيل من الروّاد في العلوم والتقنية والقيادة.", targetGender: "male", minAge: 12, maxAge: 18, capacity: 60, managerUserId: mgrBoys.id, membershipConditions: "طالب في المرحلة المتوسطة أو الثانوية.", sortOrder: 5 },
    ["الروبوت والإلكترونيات", "التجارب العلمية", "القيادة والعمل الجماعي", "ريادة الأعمال"]);
  const kids = await club({ slug: "young-talents", name: "نادي الموهوبين الصغار", color: "#f59e0b", description: "أنشطة استكشافية ممتعة للأطفال الموهوبين من الجنسين.", goals: "اكتشاف الميول مبكراً عبر اللعب والتجربة.", targetGender: "both", minAge: 8, maxAge: 11, capacity: 40, admissionMethod: "diagnostic", membershipConditions: "موافقة ولي الأمر وإكمال الاختبار التشخيصي.", sortOrder: 6 },
    ["الرياضيات والألغاز", "التجارب العلمية", "التصميم والرسم"]);
  const uni = await club({ slug: "university-researchers", name: "نادي الباحثين الجامعيين", color: "#7c3aed", description: "مجتمع لطلاب وطالبات الجامعة المهتمين بالبحث العلمي.", goals: "دعم النشر العلمي والمشاركة في المؤتمرات.", targetGender: "both", minAge: 18, maxAge: 30, admissionMethod: "open", sortOrder: 7 },
    ["البحث العلمي", "الذكاء الاصطناعي", "الكتابة والإلقاء"]);
  await db.update(schema.clubs).set({ managerUserId: mgrClub.id }).where(eq(schema.clubs.id, kayan.id));
  await grant(mgrClub.id, "club_manager", "club", kayan.id);
  await grant(mgrGirls.id, "club_manager", "club", girls.id);
  await grant(mgrBoys.id, "club_manager", "club", boys.id);

  // ─────────── مجالات الأندية الجديدة ───────────
  async function newSpec(clubId: string, name: string, description: string, interestNames: string[], supervisor?: string, color?: string, icon?: string) {
    const [s] = await db.insert(schema.specializations).values({ clubId, name, description, goals: "تنمية المهارات عبر مشروعات تطبيقية.", supervisorUserId: supervisor, color, icon, active: true }).returning();
    await db.insert(schema.specializationInterests).values(I(...interestNames).map((interestId) => ({ specializationId: s.id, interestId })));
    return s;
  }
  const gTech = await newSpec(girls.id, "البرمجة والتطبيقات", "تصميم وبرمجة التطبيقات والمواقع.", ["البرمجة وتطوير التطبيقات", "الذكاء الاصطناعي"], trainerF.id, "#0891b2", "code");
  const gDesign = await newSpec(girls.id, "التصميم والابتكار", "التفكير التصميمي وبناء النماذج الأولية.", ["التصميم والرسم", "الابتكار والاختراع"], trainerF.id, "#db2777", "palette");
  const bRobot = await newSpec(boys.id, "الروبوت والإلكترونيات", "بناء الروبوتات وبرمجتها والمنافسات.", ["الروبوت والإلكترونيات", "البرمجة وتطوير التطبيقات"], trainer.id, "#2563eb", "bot");
  const bLead = await newSpec(boys.id, "القيادة وريادة الأعمال", "مهارات القيادة وتأسيس المشروعات الناشئة.", ["القيادة والعمل الجماعي", "ريادة الأعمال"], mgrBoys.id, "#ea580c", "rocket");
  const kSci = await newSpec(kids.id, "العالِم الصغير", "تجارب علمية ممتعة وآمنة.", ["التجارب العلمية", "الرياضيات والألغاز"], supSci.id, "#16a34a", "flask-conical");
  const uRes = await newSpec(uni.id, "البحث والنشر العلمي", "منهجية البحث والكتابة العلمية.", ["البحث العلمي", "الكتابة والإلقاء"], supSci.id, "#7c3aed", "microscope");
  const ai = spec("التقنية والذكاء الاصطناعي"), sci = spec("العلوم والبحث العلمي"), innov = spec("الابتكار والإبداع"), math = spec("الرياضيات والتفكير");
  await db.update(schema.specializations).set({ supervisorUserId: supAI.id }).where(eq(schema.specializations.id, ai.id));
  await db.update(schema.specializations).set({ supervisorUserId: supSci.id }).where(eq(schema.specializations.id, sci.id));
  await grant(supAI.id, "specialization_supervisor", "specialization", ai.id);
  await grant(supSci.id, "specialization_supervisor", "specialization", sci.id);
  await grant(supSci.id, "specialization_supervisor", "specialization", kSci.id);
  await grant(supSci.id, "specialization_supervisor", "specialization", uRes.id);
  await grant(trainerF.id, "specialization_supervisor", "specialization", gTech.id);
  await grant(trainerF.id, "specialization_supervisor", "specialization", gDesign.id);
  await grant(trainer.id, "specialization_supervisor", "specialization", bRobot.id);
  await grant(trainer.id, "trainer");
  await grant(trainerF.id, "trainer");

  // ─────────── الطلاب والطالبات ───────────
  type S = { key: string; name: string; gender: "male" | "female"; age: number; city: string; edu: string; likes: string[]; hobbies: string; skills: string; goals: string };
  const people: S[] = [
    { key: "ahmed", name: "أحمد خالد السالم", gender: "male", age: 15, city: "الرياض", edu: "الصف الأول الثانوي", likes: ["البرمجة وتطوير التطبيقات", "الذكاء الاصطناعي", "الروبوت والإلكترونيات"], hobbies: "البرمجة، ألعاب الألغاز، كرة القدم", skills: "Python، Scratch، أساسيات Arduino", goals: "أن أبني تطبيقاً يخدم مدرستي وأشارك في أولمبياد البرمجة." },
    { key: "omar", name: "عمر فيصل الدوسري", gender: "male", age: 17, city: "الدمام", edu: "الصف الثالث الثانوي", likes: ["الروبوت والإلكترونيات", "القيادة والعمل الجماعي", "الابتكار والاختراع"], hobbies: "الروبوت، التطوع", skills: "قيادة الفرق، تجميع الدوائر الإلكترونية", goals: "قيادة فريق روبوت في منافسة دولية." },
    { key: "khalid", name: "خالد سعود العنزي", gender: "male", age: 13, city: "حائل", edu: "الصف الثاني المتوسط", likes: ["الرياضيات والألغاز", "التفكير المنطقي"], hobbies: "الشطرنج، الألغاز", skills: "الحساب الذهني", goals: "أن أطور مهاراتي في الرياضيات." },
    { key: "yousef", name: "يوسف إبراهيم الدوسري", gender: "male", age: 9, city: "المدينة المنورة", edu: "الصف الرابع الابتدائي", likes: ["التجارب العلمية", "الرياضيات والألغاز"], hobbies: "التجارب، الليغو", skills: "البناء بالمكعبات", goals: "أحب أن أصير عالماً." },
    { key: "faisal", name: "فيصل عبدالرحمن القرني", gender: "male", age: 20, city: "أبها", edu: "جامعي - السنة الثانية", likes: ["البحث العلمي", "الذكاء الاصطناعي", "الكتابة والإلقاء"], hobbies: "القراءة، الكتابة", skills: "تحليل البيانات، الكتابة العلمية", goals: "نشر أول ورقة علمية لي." },
    { key: "saad", name: "سعد محمد الشمري", gender: "male", age: 14, city: "حائل", edu: "الصف الثالث المتوسط", likes: ["ريادة الأعمال", "القيادة والعمل الجماعي"], hobbies: "التجارة الإلكترونية", skills: "التسويق", goals: "تأسيس مشروع صغير." },
    { key: "majed", name: "ماجد علي الحربي", gender: "male", age: 16, city: "المدينة المنورة", edu: "الصف الثاني الثانوي", likes: ["التجارب العلمية", "البحث العلمي"], hobbies: "الفلك", skills: "التصوير الفلكي", goals: "المشاركة في معرض إبداع." },
    { key: "sara", name: "سارة عبدالله المالكي", gender: "female", age: 15, city: "جدة", edu: "الصف الأول الثانوي", likes: ["التصميم والرسم", "الابتكار والاختراع", "البرمجة وتطوير التطبيقات"], hobbies: "الرسم الرقمي، تصميم الواجهات", skills: "Figma، الرسم، HTML", goals: "تصميم تطبيق تعليمي للأطفال." },
    { key: "noura", name: "نورة سعد القحطاني", gender: "female", age: 16, city: "الرياض", edu: "الصف الثاني الثانوي", likes: ["الذكاء الاصطناعي", "البرمجة وتطوير التطبيقات", "البحث العلمي"], hobbies: "البرمجة، القراءة العلمية", skills: "Python، تعلم الآلة المبتدئ", goals: "بناء نموذج ذكاء اصطناعي يساعد المكفوفين." },
    { key: "reem", name: "ريم أحمد الشهري", gender: "female", age: 13, city: "أبها", edu: "الصف الثاني المتوسط", likes: ["الكتابة والإلقاء", "التصميم والرسم"], hobbies: "كتابة القصص", skills: "الإلقاء", goals: "تأليف كتاب قصص." },
    { key: "lama", name: "لمى إبراهيم الدوسري", gender: "female", age: 10, city: "المدينة المنورة", edu: "الصف الخامس الابتدائي", likes: ["التصميم والرسم", "التجارب العلمية"], hobbies: "الرسم، الأشغال اليدوية", skills: "الرسم بالألوان المائية", goals: "أن أتعلم أشياء جديدة." },
    { key: "hind", name: "هند ماجد العمري", gender: "female", age: 19, city: "الرياض", edu: "جامعي - السنة الأولى", likes: ["البحث العلمي", "التجارب العلمية"], hobbies: "المختبرات", skills: "منهجية البحث", goals: "المشاركة في مؤتمر علمي." },
    { key: "jood", name: "جود فهد الزهراني", gender: "female", age: 12, city: "الطائف", edu: "الصف الأول المتوسط", likes: ["الرياضيات والألغاز", "الذكاء الاصطناعي"], hobbies: "الألغاز", skills: "التفكير المنطقي", goals: "التعرف على مجالات الموهبة." },
    { key: "ghada", name: "غادة ناصر العتيبي", gender: "female", age: 14, city: "الرياض", edu: "الصف الثالث المتوسط", likes: ["الابتكار والاختراع"], hobbies: "الاختراعات البسيطة", skills: "النماذج اليدوية", goals: "تسجيل براءة اختراع." },
    { key: "dana", name: "دانة صالح المطيري", gender: "female", age: 15, city: "بريدة", edu: "الصف الأول الثانوي", likes: ["التصميم والرسم"], hobbies: "التصوير", skills: "التصوير الفوتوغرافي", goals: "تطوير مهارات التصوير." },
  ];
  const genericNames: [string, "male" | "female", number, string][] = [
    ["عبدالرحمن يوسف", "male", 14, "الرياض"], ["تركي سلطان", "male", 16, "جدة"], ["زياد حمد", "male", 13, "المدينة المنورة"], ["مازن عادل", "male", 15, "الدمام"], ["بدر هاني", "male", 17, "مكة المكرمة"], ["راكان مشعل", "male", 12, "تبوك"],
    ["شهد عبدالعزيز", "female", 14, "الرياض"], ["رغد خالد", "female", 16, "جدة"], ["ليان سامي", "female", 13, "المدينة المنورة"], ["جنى طلال", "female", 15, "الخبر"], ["روان بندر", "female", 17, "مكة المكرمة"], ["ريما وليد", "female", 12, "الطائف"],
  ];
  const likesPool = Object.keys(interests);
  genericNames.forEach(([n, g, a, c], i) => people.push({ key: `m${String(i + 1).padStart(2, "0")}`, name: n, gender: g, age: a, city: c, edu: a >= 15 ? "المرحلة الثانوية" : "المرحلة المتوسطة", likes: [likesPool[i % 12], likesPool[(i * 5 + 3) % 12]], hobbies: "القراءة", skills: "العمل الجماعي", goals: "اكتشاف موهبتي وتنميتها." }));

  const U: Record<string, string> = {};
  const A: Record<string, string> = {};
  const emailOf = (p: S) => p.key.startsWith("m") && p.key.length === 3 ? `member.${p.key.slice(1)}@kayan.demo` : `${p.key}@kayan.demo`;
  for (const p of people) {
    const minor = p.age < 18;
    const isParentChild = p.key === "yousef" || p.key === "lama";
    const { user, app } = await submitApplication({
      fullName: p.name, email: emailOf(p), phone: "05" + Math.floor(10000000 + Math.random() * 89999999), password: PASSWORD,
      birthDate: birth(p.age), gender: p.gender, city: p.city, educationLevel: p.edu, hobbies: p.hobbies, skills: p.skills,
      experience: "مشاركات مدرسية ومسابقات محلية.", goals: p.goals, interestIds: I(...p.likes), exploreInterestIds: I(p.likes[0]),
      guardian: minor ? { fullName: isParentChild ? "إبراهيم الدوسري" : "ولي أمر " + p.name.split(" ")[0], relation: "الأب", phone: "0500000000", email: isParentChild ? "parent@kayan.demo" : undefined, consent: true } : null,
      requestedClubId: null, answers: {}, acceptTerms: true, acceptPrivacy: true,
    });
    U[p.key] = user.id; A[p.key] = app.id;
    if (isParentChild) await db.update(schema.guardians).set({ guardianUserId: parent.id }).where(eq(schema.guardians.memberUserId, user.id));
  }

  // الاختبار التشخيصي: إجابات تعكس ميول كل مشارك
  const t = (await loadTest(test.id))!;
  async function diagnose(p: S) {
    const pref = new Set(I(...p.likes));
    const scoreOpt = (q: (typeof t.questions)[number], optId: string) => q.weights.filter((w) => w.optionId === optId && pref.has(w.interestId)).reduce((s, w) => s + w.weight, 0);
    const answers: Record<string, string | string[] | number> = {};
    for (const q of t.questions) {
      if (q.type === "scale") answers[q.id] = q.weights.some((w) => pref.has(w.interestId)) ? q.scaleMax : 2;
      else {
        const sorted = [...q.options].sort((a, b) => scoreOpt(q, b.id) - scoreOpt(q, a.id));
        answers[q.id] = q.type === "multi" ? sorted.slice(0, 2).map((o) => o.id) : sorted[0].id;
      }
    }
    await submitAttempt(U[p.key], test.id, answers);
  }
  const P = Object.fromEntries(people.map((p) => [p.key, p]));
  for (const k of people.map((p) => p.key).filter((k) => !["saad", "majed", "dana", "ghada"].includes(k))) await diagnose(P[k]);

  // قرارات الطلبات
  const decide = (k: string, toStatus: string, targetClubId?: string, reason?: string, actor = admin.id) =>
    changeApplicationStatus({ applicationId: A[k], toStatus, targetClubId, reason, actorId: actor });
  const join = (k: string, clubId: string) => db.insert(schema.memberships).values({ userId: U[k], clubId, status: "active" }).onConflictDoNothing();
  await decide("ahmed", "under_review", undefined, "مراجعة الملف");
  await decide("ahmed", "accepted_club", kayan.id, "اجتاز التشخيص بتميز في التقنية");
  await join("ahmed", boys.id);
  await decide("omar", "accepted_club", kayan.id, "خبرة سابقة في الروبوت");
  await join("omar", boys.id);
  await decide("khalid", "accepted_promising", promising.id, "واعد في الرياضيات");
  await decide("yousef", "accepted_club", kids.id, "نتيجة تشخيصية مميزة");
  await decide("faisal", "accepted_club", uni.id, "قبول مباشر");
  await decide("sara", "accepted_club", girls.id, "ملف تصميم مميز");
  await join("sara", kayan.id);
  await decide("noura", "accepted_club", kayan.id, "تميز في الذكاء الاصطناعي");
  await join("noura", girls.id);
  await decide("reem", "accepted_general", general.id, "البدء في المجتمع العام للاستكشاف");
  await decide("lama", "accepted_club", kids.id, "موافقة ولي الأمر واكتمال التشخيص");
  await decide("hind", "accepted_club", uni.id, "قبول مباشر");
  await decide("jood", "under_review", undefined, "بانتظار مقابلة قصيرة");
  await decide("majed", "awaiting_diagnostic", undefined, "يرجى إكمال الاختبار التشخيصي");
  await decide("ghada", "waitlist", undefined, "اكتمل العدد في الدفعة الحالية");
  await decide("dana", "incomplete", undefined, "يرجى إرفاق نموذج من أعمالك");
  // saad يبقى «طلب جديد»
  const generic = people.filter((p) => /^m\d\d$/.test(p.key));
  for (const [i, p] of generic.entries()) {
    if (i === 11) { await decide(p.key, "rejected", undefined, "لا يستوفي شروط الفئة العمرية للدفعة الحالية"); continue; }
    const target = i % 3 === 0 ? kayan : i % 3 === 1 ? (p.gender === "female" ? girls : boys) : (i % 2 ? promising : general);
    await decide(p.key, target === kayan || target === girls || target === boys ? "accepted_club" : target === promising ? "accepted_promising" : "accepted_general", target.id, "قرار لجنة القبول");
  }

  // عضويات المجالات
  const specJoin = (k: string, specializationId: string, status = "active") => db.insert(schema.specializationMembers).values({ userId: U[k], specializationId, status }).onConflictDoNothing();
  await specJoin("ahmed", ai.id); await specJoin("ahmed", bRobot.id); await specJoin("ahmed", math.id, "pending");
  await specJoin("omar", ai.id); await specJoin("omar", bRobot.id); await specJoin("omar", bLead.id);
  await specJoin("noura", ai.id); await specJoin("noura", sci.id); await specJoin("noura", gTech.id);
  await specJoin("sara", gDesign.id); await specJoin("sara", gTech.id); await specJoin("sara", innov.id);
  await specJoin("yousef", kSci.id); await specJoin("lama", kSci.id);
  await specJoin("faisal", uRes.id); await specJoin("hind", uRes.id);
  for (const [i, p] of generic.entries()) {
    if (i === 11) continue;
    const m = await db.select().from(schema.memberships).where(eq(schema.memberships.userId, U[p.key]));
    if (m.some((x) => x.clubId === kayan.id)) await specJoin(p.key, [ai, sci, innov, math][i % 4].id);
    if (m.some((x) => x.clubId === girls.id)) await specJoin(p.key, gDesign.id);
    if (m.some((x) => x.clubId === boys.id)) await specJoin(p.key, bRobot.id);
  }

  // ─────────── المجموعات ───────────
  async function group(name: string, description: string, leader: string | null, scopes: [string, string][], members: string[], invited: string[] = []) {
    const [g] = await db.insert(schema.groups).values({ name, description, goals: "إنجاز مشروع مشترك وتبادل الخبرات.", leaderUserId: leader, discussionEnabled: true, createdBy: admin.id }).returning();
    await db.insert(schema.groupScopes).values(scopes.map(([scopeType, scopeId]) => ({ groupId: g.id, scopeType, scopeId })));
    const rows = [...new Set(members)].map((userId) => ({ groupId: g.id, userId, role: userId === leader ? "leader" : "member", status: "active" }));
    rows.push(...invited.map((userId) => ({ groupId: g.id, userId, role: "member", status: "invited" })));
    await db.insert(schema.groupMembers).values(rows).onConflictDoNothing();
    if (invited.length) await notify(invited, { title: `دعوة للانضمام إلى مجموعة «${name}»`, link: "/app/groups", kind: "invite" });
    return g;
  }
  const gAI = await group("فريق نماذج الذكاء الاصطناعي", "فريق يبني نماذج تعلم آلة لحل مشكلات مجتمعية.", U.omar, [["specialization", ai.id]], [U.omar, U.ahmed, U.noura], [U.sara]);
  await grant(U.omar, "group_leader", "group", gAI.id);
  const gRobot = await group("فريق روبوت الروّاد", "الاستعداد لمنافسة الروبوت الوطنية.", U.omar, [["specialization", bRobot.id], ["club", boys.id]], [U.omar, U.ahmed]);
  await grant(U.omar, "group_leader", "group", gRobot.id);
  const gJoint = await group("مختبر الابتكار المشترك", "مجموعة مشتركة بين مجالي الابتكار والتصميم وبين ناديين.", U.noura, [["specialization", innov.id], ["specialization", gDesign.id], ["club", kayan.id], ["club", girls.id]], [U.noura, U.sara], [U.reem]);
  await grant(U.noura, "group_leader", "group", gJoint.id);
  const gKids = await group("مستكشفو العلوم الصغار", "تجارب أسبوعية للأطفال بإشراف المختصين.", null, [["specialization", kSci.id]], [U.yousef, U.lama]);
  await group("حلقة الكتابة العلمية", "مراجعة الأوراق البحثية وتحسين الكتابة.", U.faisal, [["specialization", uRes.id]], [U.faisal, U.hind]);

  // ─────────── الفعاليات ───────────
  const ev = (data: Partial<typeof schema.events.$inferInsert> & { title: string }, targets: { targetType: "club" | "specialization" | "group" | "all"; targetId: string | null }[], actor = admin.id) =>
    saveEvent(actor, { status: "published", registrationMode: "auto", registrationLevel: "event", waitlistEnabled: true, certificateEnabled: false, certificateMinAttendance: 75, ...data } as never, targets as never);
  const comps = async (eventId: string) => db.select().from(schema.eventComponents).where(eq(schema.eventComponents.eventId, eventId)).orderBy(schema.eventComponents.sortOrder);
  async function setComponents(eventId: string, list: Partial<typeof schema.eventComponents.$inferInsert>[]) {
    await db.delete(schema.eventComponents).where(eq(schema.eventComponents.eventId, eventId));
    await db.insert(schema.eventComponents).values(list.map((c, i) => ({ eventId, sortOrder: i, attendanceRequired: true, evaluationEnabled: true, ...c, title: c.title! })));
    return comps(eventId);
  }

  // 1) محاضرة منتهية بمكون واحد
  const e1 = await ev({ title: "محاضرة: كيف تكتشف موهبتك؟", summary: "محاضرة تعريفية عن الموهبة وطرق اكتشافها.", typeId: eventType["محاضرة"], structure: "single", startAt: at(-20, 19), endAt: at(-20, 20, 30), onlineUrl: "https://meet.example.com/kayan-talent", certificateEnabled: true, certificateMinAttendance: 100, certificateTitle: "شهادة حضور محاضرة اكتشاف الموهبة" }, [{ targetType: "all", targetId: null }]);
  await db.update(schema.eventComponents).set({ presenterName: "د. هيفاء الزهراني", presenterUserId: supAI.id, typeId: compType["محاضرة"] }).where(eq(schema.eventComponents.eventId, e1));
  const e1Att = ["ahmed", "omar", "noura", "sara", "reem", "faisal", "hind", "khalid", ...generic.slice(0, 8).map((p) => p.key)];
  for (const k of e1Att) await register(U[k], e1, null);
  const [e1c] = await comps(e1);
  await markAttendance(supAI.id, e1c.id, e1Att.map((k, i) => ({ userId: U[k], status: i % 7 === 6 ? "absent" : "present" })));
  await issueCertificates(admin.id, e1);
  await db.update(schema.events).set({ status: "closed" }).where(eq(schema.events.id, e1));
  for (const [i, k] of e1Att.slice(0, 8).entries()) await db.insert(schema.evaluations).values({ eventId: e1, componentId: e1c.id, userId: U[k], rating: 4 + (i % 2), comment: i % 2 ? "محاضرة ملهمة جداً" : "استفدت كثيراً" });

  // 2) برنامج تدريبي ممتد (4 لقاءات)
  const e2 = await ev({ title: "برنامج أساسيات البرمجة بلغة Python", summary: "برنامج تدريبي من أربعة لقاءات أسبوعية.", typeId: eventType["برنامج تدريبي"], structure: "extended", startAt: at(-14, 18), endAt: at(7, 20), location: "مقر الجمعية - قاعة الابتكار", capacity: 25, certificateEnabled: true, certificateMinAttendance: 75, certificateTitle: "شهادة إتمام برنامج Python" },
    [{ targetType: "specialization", targetId: ai.id }, { targetType: "specialization", targetId: gTech.id }, { targetType: "specialization", targetId: bRobot.id }], supAI.id);
  const e2c = await setComponents(e2, [0, 1, 2, 3].map((w) => ({ title: `اللقاء ${["الأول", "الثاني", "الثالث", "الرابع"][w]}: ${["المتغيرات والأنواع", "الشروط والحلقات", "الدوال والقوائم", "مشروع تطبيقي"][w]}`, typeId: compType["لقاء"], presenterName: "م. ريان الغامدي", presenterUserId: trainer.id, startAt: at(-14 + w * 7, 18), endAt: at(-14 + w * 7, 20), location: "قاعة الابتكار", assignment: w === 1 ? "اكتب برنامجاً يطبع جدول الضرب لأي رقم." : w === 3 ? "سلّم مشروعك النهائي برابط." : null, materials: [{ title: "شرائح اللقاء", url: "https://example.com/python-" + (w + 1) }] })));
  await grant(trainer.id, "trainer", "event", e2);
  const e2Regs = ["ahmed", "omar", "noura", "sara"];
  for (const k of e2Regs) await register(U[k], e2, null);
  for (const [w, c] of e2c.slice(0, 2).entries()) await markAttendance(trainer.id, c.id, e2Regs.map((k, i) => ({ userId: U[k], status: w === 1 && i === 3 ? "absent" : i === 2 && w === 0 ? "late" : "present" })));
  await db.insert(schema.assignmentSubmissions).values([
    { componentId: e2c[1].id, userId: U.ahmed, content: "for i in range(1, 11): print(n, 'x', i, '=', n*i)", grade: 95, feedback: "ممتاز ومنظم" },
    { componentId: e2c[1].id, userId: U.noura, content: "حل باستخدام الدوال مع إدخال من المستخدم", url: "https://github.com/example/table", grade: 100, feedback: "حل إبداعي" },
  ]);
  for (const k of ["ahmed", "noura"]) await awardPoints(U[k], "assignment_submitted", { type: "event_component", id: e2c[1].id });

  // 3) ملتقى مركب مستقبلي بتسجيل لكل مكون
  const e3 = await ev({ title: "ملتقى كيان للموهبة والابتكار 2027", summary: "ملتقى سنوي يضم محاضرات وورشاً ومعرضاً للمشروعات.", description: "يجمع الملتقى أعضاء الأندية من مختلف المجالات في يوم حافل بالتعلم والتجربة.", typeId: eventType["ملتقى"], structure: "composite", startAt: at(25, 9), endAt: at(25, 16), location: "مركز المؤتمرات - المدينة المنورة", registrationLevel: "component", certificateEnabled: true, certificateMinAttendance: 50 },
    [{ targetType: "club", targetId: kayan.id }, { targetType: "club", targetId: girls.id }, { targetType: "club", targetId: boys.id }, { targetType: "specialization", targetId: innov.id }, { targetType: "group", targetId: gJoint.id }]);
  const e3c = await setComponents(e3, [
    { title: "المحاضرة الافتتاحية: مستقبل الموهبة في عصر الذكاء الاصطناعي", typeId: compType["محاضرة"], presenterName: "د. هيفاء الزهراني", presenterUserId: supAI.id, startAt: at(25, 9), endAt: at(25, 10), location: "القاعة الرئيسية", capacity: 200 },
    { title: "ورشة: نماذج أولية بالطباعة ثلاثية الأبعاد", typeId: compType["ورشة"], presenterName: "م. أمل السبيعي", presenterUserId: trainerF.id, startAt: at(25, 10, 30), endAt: at(25, 12), location: "معمل التصنيع", capacity: 3 },
    { title: "ورشة: بناء روبوت ذاتي الحركة", typeId: compType["ورشة"], presenterName: "م. ريان الغامدي", presenterUserId: trainer.id, startAt: at(25, 10, 30), endAt: at(25, 12), location: "معمل الروبوت", capacity: 15 },
    { title: "جلسة حوارية: قصص نجاح موهوبين", typeId: compType["جلسة"], presenterName: "ضيوف الملتقى", startAt: at(25, 13), endAt: at(25, 14), location: "القاعة الرئيسية" },
    { title: "معرض مشروعات الأعضاء", typeId: compType["معرض"], startAt: at(25, 14), endAt: at(25, 16), location: "البهو", attendanceRequired: false },
  ]);
  for (const k of ["ahmed", "omar", "noura", "sara"]) await register(U[k], e3, e3c[0].id);
  for (const k of ["sara", "noura", "ahmed", "omar"]) await register(U[k], e3, e3c[1].id); // الرابع إلى قائمة الانتظار
  for (const k of ["ahmed", "omar"]) await register(U[k], e3, e3c[2].id);

  // 4) ورشة للطالبات بموافقة
  const e4 = await ev({ title: "ورشة التفكير التصميمي للمبتكرات", summary: "ورشة تطبيقية لتصميم حلول لمشكلات حقيقية.", typeId: eventType["ورشة عمل"], structure: "single", startAt: at(10, 16), endAt: at(10, 19), location: "مقر نادي المبتكرات - جدة", capacity: 20, registrationMode: "approval", eligibleGender: "female", eligibleMinAge: 12, eligibleMaxAge: 18 },
    [{ targetType: "club", targetId: girls.id }, { targetType: "club", targetId: kayan.id }], mgrGirls.id);
  await db.update(schema.eventComponents).set({ presenterName: "م. أمل السبيعي", presenterUserId: trainerF.id, typeId: compType["ورشة"] }).where(eq(schema.eventComponents.eventId, e4));
  for (const k of ["sara", "noura", ...generic.filter((p) => p.gender === "female").slice(0, 3).map((p) => p.key)]) { try { await register(U[k], e4, null); } catch { /* غير مؤهل */ } }
  const [saraReg] = await db.select().from(schema.registrations).where(and(eq(schema.registrations.eventId, e4), eq(schema.registrations.userId, U.sara)));
  await decideRegistration(mgrGirls.id, saraReg.id, "confirmed");

  // 5) تحدٍّ للصغار
  const e5 = await ev({ title: "تحدي العالِم الصغير", summary: "تحدٍّ ممتع لتصميم تجربة علمية في المنزل.", typeId: eventType["تحدٍّ أو مسابقة"], structure: "single", startAt: at(5, 16), endAt: at(5, 18), onlineUrl: "https://meet.example.com/young-scientist", eligibleMinAge: 8, eligibleMaxAge: 11 }, [{ targetType: "club", targetId: kids.id }]);
  for (const k of ["yousef", "lama"]) await register(U[k], e5, null);

  // 6) لقاء للباحثين + 7) هاكاثون مسودة
  const e6 = await ev({ title: "لقاء: كيف تختار مؤتمرك العلمي الأول", summary: "لقاء حواري مفتوح.", typeId: eventType["لقاء"], structure: "single", startAt: at(3, 20), endAt: at(3, 21), onlineUrl: "https://meet.example.com/research" }, [{ targetType: "club", targetId: uni.id }], supSci.id);
  for (const k of ["faisal", "hind"]) await register(U[k], e6, null);
  await ev({ title: "هاكاثون كيان للذكاء الاصطناعي", summary: "48 ساعة لبناء حلول ذكية (مسودة قيد الإعداد).", typeId: eventType["هاكاثون"], structure: "composite", status: "draft", startAt: at(45, 9), endAt: at(47, 18), capacity: 60 }, [{ targetType: "specialization", targetId: ai.id }, { targetType: "specialization", targetId: gTech.id }, { targetType: "club", targetId: uni.id }]);

  // ─────────── المجتمع والتفاعل ───────────
  async function post(author: string, scopeType: string, scopeId: string | null, content: string, extra: Partial<typeof schema.posts.$inferInsert> = {}) {
    const [p] = await db.insert(schema.posts).values({ authorId: author, scopeType, scopeId, content, ...extra }).returning();
    if ((extra.status ?? "published") === "published" && extra.kind !== "announcement") await awardPoints(author, "post_created", { type: "post", id: p.id });
    return p;
  }
  await post(admin.id, "platform", null, "يسعدنا الإعلان عن فتح التسجيل في ملتقى كيان للموهبة والابتكار 2027. سجّلوا في الورش مبكراً فالمقاعد محدودة!", { kind: "announcement", title: "التسجيل في الملتقى السنوي", pinned: true });
  await post(mgrClub.id, "club", kayan.id, "تذكير: آخر موعد لتسليم مشروعات الفصل الأول نهاية الشهر.", { kind: "announcement", title: "موعد تسليم المشروعات" });
  await post(mgrGirls.id, "club", girls.id, "مرحباً بالمنضمات الجدد إلى نادي المبتكرات 🌟", { kind: "announcement", title: "ترحيب" });
  const p1 = await post(U.noura, "specialization", ai.id, "شاركت اليوم نموذجاً بسيطاً لتصنيف الصور باستخدام Teachable Machine، من جرّبه؟", { kind: "post" });
  const p2 = await post(U.ahmed, "group", gAI.id, "ما أفضل مكتبة لمعالجة اللغة العربية للمبتدئين؟", { kind: "question", title: "سؤال عن معالجة اللغة العربية" });
  const p3 = await post(U.omar, "club", boys.id, "فريق الروّاد أنهى تجميع الهيكل الأول للروبوت 🤖", { kind: "post" });
  await post(U.reem, "club", general.id, "كتبت قصة قصيرة عن طفلة تخترع آلة للمطر، هل يمكن نشرها هنا؟", { kind: "post", status: "pending" });
  await post(U.sara, "specialization", gDesign.id, "هذا تصميمي الأول لواجهة تطبيق تعليمي، أنتظر ملاحظاتكن.", { kind: "post", status: "pending" });
  for (const [p, cs] of [[p1, [["ahmed", "جربته! فكرة رائعة"], ["omar", "يمكن ربطه بالكاميرا مباشرة"]]], [p2, [["noura", "جرّب CAMeL Tools"], ["supAI", "سنخصص لها لقاءً قريباً"]]], [p3, [["ahmed", "بالتوفيق يا أبطال"]]]] as const) {
    for (const [k, text] of cs) { const author = k === "supAI" ? supAI.id : U[k]; const [c] = await db.insert(schema.comments).values({ postId: p.id, authorId: author, content: text }).returning(); await awardPoints(author, "comment_created", { type: "comment", id: c.id }); }
  }
  for (const k of ["ahmed", "omar", "sara", "reem"]) await db.insert(schema.reactions).values({ postId: p1.id, userId: U[k] }).onConflictDoNothing();
  for (const k of ["noura", "omar"]) await db.insert(schema.reactions).values({ postId: p3.id, userId: U[k] }).onConflictDoNothing();
  await db.insert(schema.contentReports).values({ reporterId: U.sara, entityType: "post", entityId: p3.id, reason: "يرجى التأكد من عدم ظهور وجوه الطلاب في الصور" });

  // المشروعات
  async function project(owner: string, title: string, description: string, links: { group?: string; spec?: string; event?: string }, members: string[], status = "in_progress") {
    const [p] = await db.insert(schema.projects).values({ ownerId: owner, title, description, groupId: links.group, specializationId: links.spec, eventId: links.event, status, links: [] }).returning();
    await db.insert(schema.projectMembers).values([...new Set([owner, ...members])].map((userId) => ({ projectId: p.id, userId })));
    await awardPoints(owner, "project_created", { type: "project", id: p.id });
    return p;
  }
  await project(U.noura, "عين ذكية للمكفوفين", "تطبيق يصف المشهد صوتياً باستخدام الرؤية الحاسوبية.", { group: gAI.id, spec: ai.id }, [U.ahmed, U.omar], "submitted");
  await project(U.omar, "روبوت فرز النفايات", "روبوت يفرز المواد القابلة لإعادة التدوير.", { group: gRobot.id, spec: bRobot.id }, [U.ahmed]);
  await project(U.sara, "تطبيق حروفي للأطفال", "تطبيق تفاعلي لتعليم الحروف العربية.", { spec: gDesign.id, group: gJoint.id }, [U.noura], "approved");
  await project(U.faisal, "دراسة: أثر الذكاء الاصطناعي على التعلم الذاتي", "ورقة بحثية قيد الكتابة.", { spec: uRes.id }, [U.hind], "idea");

  // الإنجازات
  const achs = await db.insert(schema.achievements).values([
    { userId: U.omar, title: "المركز الثاني في منافسة الروبوت الإقليمية", kind: "competition", achievedAt: "2026-10-15", clubId: boys.id, specializationId: bRobot.id, status: "verified", verifiedBy: mgrBoys.id },
    { userId: U.noura, title: "ميدالية برونزية في أولمبياد البرمجة", kind: "award", achievedAt: "2026-09-20", clubId: kayan.id, specializationId: ai.id, status: "verified", verifiedBy: supAI.id },
    { userId: U.sara, title: "أفضل تصميم في معرض المدرسة", kind: "award", achievedAt: "2026-11-02", clubId: girls.id, status: "pending" },
    { userId: U.ahmed, title: "إتمام دورة Python للمبتدئين", kind: "certificate", achievedAt: "2026-08-10", status: "pending" },
  ]).returning();
  for (const a of achs.filter((x) => x.status === "verified")) await awardPoints(a.userId, "achievement_verified", { type: "achievement", id: a.id });

  // المكتبة
  await db.insert(schema.libraryItems).values([
    { title: "دليل العضو في نادي كيان موهبة", type: "article", url: "https://example.com/member-guide", scopeType: "platform", createdBy: admin.id, description: "كل ما تحتاجه لبداية رحلتك." },
    { title: "مقدمة في تعلم الآلة (فيديو)", type: "video", url: "https://example.com/ml-intro", scopeType: "specialization", scopeId: ai.id, createdBy: supAI.id },
    { title: "كراسة التفكير التصميمي", type: "file", url: "https://example.com/design-thinking.pdf", scopeType: "club", scopeId: girls.id, createdBy: trainerF.id },
    { title: "مكتبة أنشطة العالِم الصغير", type: "link", url: "https://example.com/kids-science", scopeType: "club", scopeId: kids.id, createdBy: supSci.id },
    { title: "قالب كتابة الورقة البحثية", type: "file", url: "https://example.com/paper-template.docx", scopeType: "specialization", scopeId: uRes.id, createdBy: supSci.id },
  ]);

  // طلب بيانات مفتوح ونقاط يدوية تحفيزية
  await db.insert(schema.dataRequests).values({ userId: U.dana, type: "correct", details: "يرجى تصحيح اسم المدينة إلى بريدة." });
  for (const id of Object.values(U)) await evaluateBadges(id);

  // توزيع تواريخ الانضمام على الأشهر الماضية لإثراء الرسوم البيانية
  const keys = Object.keys(U);
  for (const [i, k] of keys.entries()) {
    const back = 160 - Math.round((i / keys.length) * 150);
    const created = new Date(NOW.getTime() - back * day);
    await db.update(schema.users).set({ createdAt: created }).where(eq(schema.users.id, U[k]));
    await db.update(schema.membershipApplications).set({ createdAt: created }).where(eq(schema.membershipApplications.id, A[k]));
    await db.update(schema.memberships).set({ joinedAt: new Date(created.getTime() + 5 * day) }).where(eq(schema.memberships.userId, U[k]));
  }
  console.log(`✓ ${keys.length} مشاركاً و9 من الطاقم و4 أندية جديدة`);
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
