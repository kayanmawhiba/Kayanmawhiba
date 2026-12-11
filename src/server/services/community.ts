import { and, eq } from "drizzle-orm";
import { db, schema } from "../db";
import type { Access, Ctx } from "../rbac";
import { getSettings } from "./settings";
import { ageFrom } from "@/lib/utils";

export type ScopeType = "platform" | "club" | "specialization" | "group";

export async function scopeCtx(scopeType: ScopeType, scopeId: string | null): Promise<Ctx> {
  if (scopeType === "club") return { clubId: scopeId };
  if (scopeType === "specialization" && scopeId) {
    const [s] = await db.select({ clubId: schema.specializations.clubId }).from(schema.specializations).where(eq(schema.specializations.id, scopeId));
    return { specializationId: scopeId, clubId: s?.clubId };
  }
  if (scopeType === "group") return { groupId: scopeId };
  return {};
}

/** هل العضو منتمٍ إلى النطاق؟ */
export async function isMemberOf(userId: string, scopeType: ScopeType, scopeId: string | null) {
  if (scopeType === "platform") return true;
  if (!scopeId) return false;
  if (scopeType === "club") {
    const [m] = await db.select().from(schema.memberships).where(and(eq(schema.memberships.userId, userId), eq(schema.memberships.clubId, scopeId), eq(schema.memberships.status, "active")));
    return !!m;
  }
  if (scopeType === "specialization") {
    const [m] = await db.select().from(schema.specializationMembers).where(and(eq(schema.specializationMembers.userId, userId), eq(schema.specializationMembers.specializationId, scopeId), eq(schema.specializationMembers.status, "active")));
    return !!m;
  }
  const [m] = await db.select().from(schema.groupMembers).where(and(eq(schema.groupMembers.userId, userId), eq(schema.groupMembers.groupId, scopeId), eq(schema.groupMembers.status, "active")));
  return !!m;
}

export async function canView(access: Access, scopeType: ScopeType, scopeId: string | null) {
  if (await isMemberOf(access.userId, scopeType, scopeId)) return true;
  const ctx = await scopeCtx(scopeType, scopeId);
  return access.can("members.view", ctx) || access.can("moderation.manage", ctx);
}

export async function isModerator(access: Access, scopeType: ScopeType, scopeId: string | null) {
  return access.can("moderation.manage", await scopeCtx(scopeType, scopeId));
}

/** يحدد هل يُسمح بالنشر وما حالة المنشور (نشر مباشر أو بانتظار الإشراف) */
export async function postPolicy(access: Access, scopeType: ScopeType, scopeId: string | null, kind: string) {
  const ctx = await scopeCtx(scopeType, scopeId);
  const moderator = access.can("moderation.manage", ctx);
  if (kind === "announcement") {
    return access.can("announcements.manage", ctx) ? { ok: true, status: "published" } : { ok: false, reason: "نشر الإعلانات للمشرفين فقط" };
  }
  if (!(await isMemberOf(access.userId, scopeType, scopeId)) && !moderator) return { ok: false, reason: "يجب أن تكون عضواً للنشر هنا" };
  if (moderator) return { ok: true, status: "published" };
  let moderate = false;
  if (scopeType === "club" && scopeId) {
    const [cs] = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.clubId, scopeId));
    if (cs && !cs.allowMemberPosts) return { ok: false, reason: "النشر في هذا النادي متاح للمشرفين فقط" };
    moderate = !!cs?.moderatePosts;
  }
  if (scopeType === "group" && scopeId) {
    const [g] = await db.select().from(schema.groups).where(eq(schema.groups.id, scopeId));
    if (g && !g.discussionEnabled) return { ok: false, reason: "النقاش مغلق في هذه المجموعة" };
  }
  const s = await getSettings();
  if (s.minor_posts_require_moderation) {
    const [p] = await db.select({ b: schema.memberProfiles.birthDate }).from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, access.userId));
    const age = ageFrom(p?.b ?? null);
    if (age != null && age < Number(s.minor_age)) moderate = true;
  }
  return { ok: true, status: moderate ? "pending" : "published" };
}
