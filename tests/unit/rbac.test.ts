import { describe, expect, it, vi } from "vitest";
vi.mock("@/server/db", () => ({ db: {}, schema: {} }));
vi.mock("@/server/auth", async (orig) => ({ ...(await orig<object>()), getCurrentUser: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(), cookies: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
import { Access, type ScopeSets } from "@/server/rbac";
import { targetsMatch } from "@/server/services/events";
import { passwordProblem } from "@/server/auth";

const sets = (p: Partial<Record<keyof ScopeSets, unknown>>): ScopeSets => ({ all: false, clubIds: new Set(), specIds: new Set(), groupIds: new Set(), eventIds: new Set(), ...p } as ScopeSets);

describe("الصلاحيات بالنطاقات", () => {
  const manager = new Access("u1", new Map([["clubs.members", sets({ clubIds: new Set(["A"]), specIds: new Set(["A-s1"]) })]]));
  it("مدير النادي يملك الصلاحية على ناديه ومجالاته فقط", () => {
    expect(manager.can("clubs.members", { clubId: "A" })).toBe(true);
    expect(manager.can("clubs.members", { specializationId: "A-s1" })).toBe(true);
    expect(manager.can("clubs.members", { clubId: "B" })).toBe(false);
    expect(manager.isPlatform("clubs.members")).toBe(false);
  });
  it("لا يملك صلاحيات لم تُمنح لدوره", () => {
    expect(manager.any("settings.manage")).toBe(false);
    expect(manager.can("settings.manage", { clubId: "A" })).toBe(false);
  });
  it("صلاحية المنصة تسري على كل النطاقات", () => {
    const admin = new Access("u2", new Map([["clubs.members", sets({ all: true })]]));
    expect(admin.can("clubs.members", { clubId: "Z" })).toBe(true);
    expect(admin.isStaff).toBe(true);
  });
});

describe("استهداف الفعاليات", () => {
  const sc = { clubIds: ["A"], specIds: ["S"], groupIds: [] } as never;
  it("يطابق الفعالية الموجهة لعدة جهات إذا انتمى العضو لإحداها", () => {
    expect(targetsMatch([{ targetType: "club", targetId: "B" }, { targetType: "specialization", targetId: "S" }], sc)).toBe(true);
    expect(targetsMatch([{ targetType: "club", targetId: "B" }], sc)).toBe(false);
    expect(targetsMatch([{ targetType: "all", targetId: null }], sc)).toBe(true);
  });
});

describe("كلمات المرور", () => {
  it("تشترط 8 أحرف على الأقل مع حروف وأرقام", () => {
    expect(passwordProblem("abc12")).not.toBeNull();
    expect(passwordProblem("abcdefgh")).not.toBeNull();
    expect(passwordProblem("abcd1234")).toBeNull();
  });
});
