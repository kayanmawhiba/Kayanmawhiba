/**
 * نظام صلاحيات متعدد المستويات بنطاقات.
 * - منح على نطاق platform يسري على كل شيء.
 * - منح على نادٍ يسري على النادي ومجالاته ومجموعاته والفعاليات المستهدفة لها.
 * - منح على مجال يسري على المجال ومجموعاته وفعالياته.
 * - منح على مجموعة/فعالية يسري عليها فقط.
 * مدير النادي لا يصل لبيانات الأندية الأخرى إلا إذا مُنح دوراً عليها (تفويض).
 */
import { cache } from "react";
import { eq, inArray, or } from "drizzle-orm";
import { db, schema } from "./db";
import type { Permission } from "./permissions";
import { getCurrentUser, type SessionUser } from "./auth";
import { redirect } from "next/navigation";

export type ScopeSets = { all: boolean; clubIds: Set<string>; specIds: Set<string>; groupIds: Set<string>; eventIds: Set<string> };
export type Ctx = { clubId?: string | null; specializationId?: string | null; groupId?: string | null; eventId?: string | null };

export class Access {
  constructor(public userId: string, private byPerm: Map<string, ScopeSets>) {}

  /** هل يملك الصلاحية في أي نطاق؟ (لإظهار عناصر القائمة) */
  any(p: Permission) {
    const s = this.byPerm.get(p);
    return !!s && (s.all || s.clubIds.size + s.specIds.size + s.groupIds.size + s.eventIds.size > 0);
  }
  isPlatform(p: Permission) { return !!this.byPerm.get(p)?.all; }
  scope(p: Permission): ScopeSets {
    return this.byPerm.get(p) ?? { all: false, clubIds: new Set(), specIds: new Set(), groupIds: new Set(), eventIds: new Set() };
  }
  /** صلاحياته مقصورة على مجموعات (قائد مجموعة طالب مثلاً) */
  get onlyGroupScoped() { const v = [...this.byPerm.values()]; return v.length > 0 && v.every((s) => !s.all && !s.clubIds.size && !s.specIds.size && !s.eventIds.size); }
  get isStaff() { return [...this.byPerm.values()].some((s) => s.all || s.clubIds.size || s.specIds.size || s.groupIds.size || s.eventIds.size); }

  can(p: Permission, ctx: Ctx = {}) {
    const s = this.byPerm.get(p);
    if (!s) return false;
    if (s.all) return true;
    if (ctx.clubId && s.clubIds.has(ctx.clubId)) return true;
    if (ctx.specializationId && s.specIds.has(ctx.specializationId)) return true;
    if (ctx.groupId && s.groupIds.has(ctx.groupId)) return true;
    if (ctx.eventId && s.eventIds.has(ctx.eventId)) return true;
    return false;
  }

  /** فحص صلاحية على فعالية: عبر النطاقات المستهدفة أو منشئها أو إسناد مباشر */
  async canOnEvent(p: Permission, eventId: string) {
    const s = this.byPerm.get(p);
    if (!s) return false;
    if (s.all || s.eventIds.has(eventId)) return true;
    const [ev] = await db.select({ createdBy: schema.events.createdBy }).from(schema.events).where(eq(schema.events.id, eventId));
    if (!ev) return false;
    if (ev.createdBy === this.userId && this.any(p)) return true;
    const targets = await db.select().from(schema.eventTargets).where(eq(schema.eventTargets.eventId, eventId));
    const comps = await db.select({ presenter: schema.eventComponents.presenterUserId }).from(schema.eventComponents).where(eq(schema.eventComponents.eventId, eventId));
    if (p === "events.attendance" && comps.some((c) => c.presenter === this.userId)) return true;
    return targets.some((t) => t.targetId && (
      (t.targetType === "club" && s.clubIds.has(t.targetId)) ||
      (t.targetType === "specialization" && s.specIds.has(t.targetId)) ||
      (t.targetType === "group" && s.groupIds.has(t.targetId))));
  }
}

export const getAccess = cache(async (userId: string): Promise<Access> => {
  const grants = await db
    .select({ perm: schema.rolePermissions.permissionKey, scopeType: schema.userRoles.scopeType, scopeId: schema.userRoles.scopeId })
    .from(schema.userRoles)
    .innerJoin(schema.rolePermissions, eq(schema.rolePermissions.roleId, schema.userRoles.roleId))
    .where(eq(schema.userRoles.userId, userId));

  const byPerm = new Map<string, ScopeSets>();
  const clubGrantIds = new Set<string>(), specGrantIds = new Set<string>();
  for (const g of grants) {
    let s = byPerm.get(g.perm);
    if (!s) byPerm.set(g.perm, (s = { all: false, clubIds: new Set(), specIds: new Set(), groupIds: new Set(), eventIds: new Set() }));
    if (g.scopeType === "platform") s.all = true;
    else if (g.scopeId) {
      if (g.scopeType === "club") { s.clubIds.add(g.scopeId); clubGrantIds.add(g.scopeId); }
      if (g.scopeType === "specialization") { s.specIds.add(g.scopeId); specGrantIds.add(g.scopeId); }
      if (g.scopeType === "group") s.groupIds.add(g.scopeId);
      if (g.scopeType === "event") s.eventIds.add(g.scopeId);
    }
  }
  // توسيع النطاقات: النادي ← مجالاته ← مجموعاتها
  if (clubGrantIds.size || specGrantIds.size) {
    const specs = clubGrantIds.size
      ? await db.select({ id: schema.specializations.id, clubId: schema.specializations.clubId }).from(schema.specializations)
        .where(inArray(schema.specializations.clubId, [...clubGrantIds]))
      : [];
    const allSpecIds = [...new Set([...specGrantIds, ...specs.map((x) => x.id)])];
    const scopeIds = [...clubGrantIds, ...allSpecIds];
    const gs = scopeIds.length
      ? await db.select().from(schema.groupScopes).where(or(inArray(schema.groupScopes.scopeId, scopeIds)))
      : [];
    for (const s of byPerm.values()) {
      if (s.all) continue;
      for (const sp of specs) if (s.clubIds.has(sp.clubId)) s.specIds.add(sp.id);
      for (const g of gs) if (s.clubIds.has(g.scopeId) || s.specIds.has(g.scopeId)) s.groupIds.add(g.groupId);
    }
  }
  return new Access(userId, byPerm);
});

export async function currentAccess() {
  const user = await getCurrentUser();
  if (!user) return null;
  return { user, access: await getAccess(user.id) };
}

/** للصفحات: يتطلب مستخدماً يملك الصلاحية (في أي نطاق) */
export async function requirePermission(p: Permission): Promise<{ user: SessionUser; access: Access }> {
  const ctx = await currentAccess();
  if (!ctx) redirect("/login");
  // لا نعيد التوجيه إلى /admin لمن لا يملك لوحة المؤشرات حتى لا تتكرر الإعادة بلا نهاية
  if (!ctx.access.any(p)) redirect(ctx.access.any("dashboard.view") ? "/admin?denied=1" : "/start?denied=1");
  return ctx;
}

export async function requireStaff() {
  const ctx = await currentAccess();
  if (!ctx) redirect("/login");
  if (!ctx.access.isStaff) redirect("/app");
  return ctx;
}

export class ForbiddenError extends Error {
  constructor(msg = "ليست لديك صلاحية لتنفيذ هذا الإجراء") { super(msg); }
}
