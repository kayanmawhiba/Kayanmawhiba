import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "../db";
import { notify } from "./notifications";
import { awardPoints } from "./gamification";
import { AppError } from "./applications";

export type Answers = Record<string, string | string[] | number>;

export async function loadTest(testId: string) {
  const [test] = await db.select().from(schema.diagnosticTests).where(eq(schema.diagnosticTests.id, testId));
  if (!test) return null;
  const questions = await db.select().from(schema.diagnosticQuestions).where(eq(schema.diagnosticQuestions.testId, testId)).orderBy(schema.diagnosticQuestions.sortOrder);
  const qIds = questions.map((q) => q.id);
  const options = qIds.length ? await db.select().from(schema.diagnosticOptions).where(inArray(schema.diagnosticOptions.questionId, qIds)).orderBy(schema.diagnosticOptions.sortOrder) : [];
  const weights = qIds.length ? await db.select().from(schema.diagnosticWeights).where(inArray(schema.diagnosticWeights.questionId, qIds)) : [];
  return {
    test,
    questions: questions.map((q) => ({
      ...q,
      options: options.filter((o) => o.questionId === q.id),
      weights: weights.filter((w) => w.questionId === q.id),
    })),
  };
}
export type LoadedTest = NonNullable<Awaited<ReturnType<typeof loadTest>>>;

/** خوارزمية التحليل: مجموع الأوزان لكل اهتمام، ثم نسبة مئوية من أقصى ما يمكن تحقيقه لكل اهتمام */
export function scoreAnswers(t: LoadedTest, answers: Answers) {
  const raw: Record<string, number> = {}, max: Record<string, number> = {};
  const add = (m: Record<string, number>, k: string, v: number) => { m[k] = (m[k] ?? 0) + v; };
  for (const q of t.questions) {
    const a = answers[q.id];
    if (q.type === "scale") {
      const v = typeof a === "number" ? a : Number(a);
      for (const w of q.weights.filter((w) => !w.optionId)) {
        add(max, w.interestId, Math.max(0, w.weight));
        if (!isNaN(v) && v > 0) add(raw, w.interestId, (w.weight * Math.min(v, q.scaleMax)) / q.scaleMax);
      }
      continue;
    }
    const chosen = new Set(Array.isArray(a) ? a : a ? [String(a)] : []);
    const perInterest: Record<string, number[]> = {};
    for (const w of q.weights.filter((w) => w.optionId)) {
      (perInterest[w.interestId] ??= []).push(w.weight);
      if (chosen.has(w.optionId!)) add(raw, w.interestId, w.weight);
    }
    for (const [iid, ws] of Object.entries(perInterest)) {
      add(max, iid, q.type === "multi" ? ws.filter((x) => x > 0).reduce((s, x) => s + x, 0) : Math.max(0, ...ws));
    }
  }
  const pct: Record<string, number> = {};
  for (const k of Object.keys(max)) pct[k] = max[k] > 0 ? Math.round(Math.max(0, (raw[k] ?? 0) / max[k]) * 100) : 0;
  return pct;
}

/** التوصيات: المجالات والأندية النشطة المرتبطة بالاهتمامات ذات الدرجات الأعلى */
export async function recommend(scores: Record<string, number>, limit = 5) {
  const specs = await db.select({ id: schema.specializations.id, name: schema.specializations.name, clubName: schema.clubs.name, interestId: schema.specializationInterests.interestId })
    .from(schema.specializations)
    .innerJoin(schema.clubs, eq(schema.clubs.id, schema.specializations.clubId))
    .innerJoin(schema.specializationInterests, eq(schema.specializationInterests.specializationId, schema.specializations.id))
    .where(and(eq(schema.specializations.active, true), eq(schema.clubs.active, true)));
  const clubs = await db.select({ id: schema.clubs.id, name: schema.clubs.name, interestId: schema.clubInterests.interestId })
    .from(schema.clubs).innerJoin(schema.clubInterests, eq(schema.clubInterests.clubId, schema.clubs.id)).where(eq(schema.clubs.active, true));
  const agg = <T extends { id: string; name: string; interestId: string }>(rows: T[], type: string, label?: (r: T) => string) => {
    const m = new Map<string, { type: string; id: string; name: string; sum: number; n: number }>();
    for (const r of rows) {
      const e = m.get(r.id) ?? { type, id: r.id, name: label ? label(r) : r.name, sum: 0, n: 0 };
      e.sum += scores[r.interestId] ?? 0; e.n++; m.set(r.id, e);
    }
    return [...m.values()].map((e) => ({ type: e.type, id: e.id, name: e.name, score: Math.round(e.sum / e.n) })).filter((e) => e.score > 0);
  };
  const specRecs = agg(specs, "specialization", (r) => `${r.name} — ${r.clubName}`).sort((a, b) => b.score - a.score).slice(0, limit);
  const clubRecs = agg(clubs, "club").sort((a, b) => b.score - a.score).slice(0, 3);
  return [...specRecs, ...clubRecs];
}

export async function submitAttempt(userId: string, testId: string, answers: Answers) {
  const t = await loadTest(testId);
  if (!t || !t.test.active) throw new AppError("الاختبار غير متاح");
  for (const q of t.questions) {
    const a = answers[q.id];
    const empty = a === undefined || a === "" || (Array.isArray(a) && a.length === 0);
    if (q.required && empty) throw new AppError(`يرجى الإجابة على: ${q.text}`);
  }
  const scores = scoreAnswers(t, answers);
  const recommendations = await recommend(scores);
  const [app] = await db.select({ id: schema.membershipApplications.id }).from(schema.membershipApplications)
    .where(eq(schema.membershipApplications.userId, userId)).orderBy(desc(schema.membershipApplications.createdAt)).limit(1);
  const [res] = await db.insert(schema.diagnosticResults).values({ testId, userId, applicationId: app?.id, answers, scores, recommendations }).returning();
  await awardPoints(userId, "diagnostic_completed", { type: "diagnostic_test", id: testId });
  await notify([userId], { title: "اكتمل الاختبار التشخيصي", body: "اطّلع على ملفك التشخيصي والمجالات المقترحة لك", link: "/app/diagnostic", kind: "diagnostic" });
  return res;
}
