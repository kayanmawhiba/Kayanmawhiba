import { describe, expect, it } from "vitest";
import { checkAudience, audienceLabel } from "@/server/services/eligibility";

const at = new Date("2026-06-01T12:00:00+03:00");
describe("أهلية الجمهور المستهدف", () => {
  it("يقبل الجميع عند عدم وجود قيود", () => {
    expect(checkAudience(null, { gender: "both", minAge: null, maxAge: null }, at).ok).toBe(true);
  });
  it("يرفض الجنس غير المطابق", () => {
    const r = checkAudience({ gender: "male", birthDate: "2012-01-01" }, { gender: "female", minAge: null, maxAge: null }, at);
    expect(r.ok).toBe(false);
    expect(r.reason).toContain("إناث");
  });
  it("يتحقق من الحدين الأدنى والأعلى للعمر", () => {
    const aud = { gender: "both" as const, minAge: 12, maxAge: 18 };
    expect(checkAudience({ gender: "female", birthDate: "2015-01-01" }, aud, at).ok).toBe(false); // 11
    expect(checkAudience({ gender: "female", birthDate: "2012-05-31" }, aud, at).ok).toBe(true); // 14
    expect(checkAudience({ gender: "female", birthDate: "2006-01-01" }, aud, at).ok).toBe(false); // 20
  });
  it("يطلب استكمال تاريخ الميلاد عند وجود قيد عمري", () => {
    expect(checkAudience({ gender: "male", birthDate: null }, { gender: "both", minAge: 10, maxAge: null }, at).reason).toContain("تاريخ الميلاد");
  });
  it("يصف الجمهور بلغة مفهومة", () => {
    expect(audienceLabel({ gender: "female", minAge: 12, maxAge: 18 })).toBe("إناث · 12–18 سنة");
  });
});
