import { describe, expect, it, vi } from "vitest";
vi.mock("@/server/db", () => ({ db: {}, schema: {} }));
import { scoreAnswers } from "@/server/services/diagnostics";

const test = {
  test: { id: "t" },
  questions: [
    { id: "q1", type: "mcq", scaleMax: 5, weights: [
      { optionId: "a", interestId: "tech", weight: 3 }, { optionId: "b", interestId: "art", weight: 3 }, { optionId: "b", interestId: "tech", weight: 1 }] },
    { id: "q2", type: "multi", scaleMax: 5, weights: [
      { optionId: "x", interestId: "tech", weight: 2 }, { optionId: "y", interestId: "tech", weight: 2 }, { optionId: "z", interestId: "art", weight: 2 }] },
    { id: "q3", type: "scale", scaleMax: 5, weights: [{ optionId: null, interestId: "sci", weight: 4 }] },
  ],
} as never;

describe("تحليل الاختبار التشخيصي", () => {
  it("يحسب النسبة لكل اهتمام نسبةً إلى أقصى درجة ممكنة", () => {
    const s = scoreAnswers(test, { q1: "a", q2: ["x", "y"], q3: 5 });
    expect(s.tech).toBe(100); // 3 + 4 من 3 + 4
    expect(s.art).toBe(0);
    expect(s.sci).toBe(100);
  });
  it("يدعم الأوزان الجزئية والتقييم الذاتي المتدرج", () => {
    const s = scoreAnswers(test, { q1: "b", q2: ["z"], q3: 3 });
    expect(s.art).toBe(100); // 3 + 2 من 3 + 2
    expect(s.tech).toBe(14); // 1 من 7
    expect(s.sci).toBe(60); // 4*3/5 من 4
  });
  it("لا يحتسب الإجابات المفقودة ولا ينتج قيماً سالبة", () => {
    const s = scoreAnswers(test, {});
    expect(Object.values(s).every((v) => v === 0)).toBe(true);
  });
});
