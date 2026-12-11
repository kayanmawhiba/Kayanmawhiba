import { and, eq, isNull, inArray, sql } from "drizzle-orm";
import { db, schema } from "../db";

export async function notify(userIds: string[], n: { title: string; body?: string; link?: string; kind?: string }) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return 0;
  for (let i = 0; i < ids.length; i += 500) {
    await db.insert(schema.notifications).values(ids.slice(i, i + 500).map((userId) => ({
      userId, title: n.title, body: n.body, link: n.link, kind: n.kind ?? "info",
    })));
  }
  return ids.length;
}

export async function unreadCount(userId: string) {
  const [r] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.notifications)
    .where(and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt)));
  return r?.c ?? 0;
}

export async function markRead(userId: string, ids?: string[]) {
  const where = ids?.length
    ? and(eq(schema.notifications.userId, userId), inArray(schema.notifications.id, ids))
    : eq(schema.notifications.userId, userId);
  await db.update(schema.notifications).set({ readAt: new Date() }).where(and(where, isNull(schema.notifications.readAt)));
}

/** أعضاء نطاق معين (لإرسال الإعلانات والإشعارات) */
export async function usersInScope(scopeType: string, scopeId: string | null): Promise<string[]> {
  if (scopeType === "platform" || !scopeId) {
    const r = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.status, "active"));
    return r.map((x) => x.id);
  }
  if (scopeType === "club") {
    const r = await db.select({ id: schema.memberships.userId }).from(schema.memberships)
      .where(and(eq(schema.memberships.clubId, scopeId), eq(schema.memberships.status, "active")));
    return r.map((x) => x.id);
  }
  if (scopeType === "specialization") {
    const r = await db.select({ id: schema.specializationMembers.userId }).from(schema.specializationMembers)
      .where(and(eq(schema.specializationMembers.specializationId, scopeId), eq(schema.specializationMembers.status, "active")));
    return r.map((x) => x.id);
  }
  if (scopeType === "group") {
    const r = await db.select({ id: schema.groupMembers.userId }).from(schema.groupMembers)
      .where(and(eq(schema.groupMembers.groupId, scopeId), eq(schema.groupMembers.status, "active")));
    return r.map((x) => x.id);
  }
  return [];
}
