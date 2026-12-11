import { desc, eq } from "drizzle-orm";
import { json, apiUser } from "../_lib";
import { db, schema } from "@/server/db";
import { markRead } from "@/server/services/notifications";

/** GET /api/v1/notifications — آخر 50 إشعاراً | POST — تعليم الكل كمقروء */
export async function GET() {
  const u = await apiUser();
  if (!u) return json({ error: "unauthenticated" }, 401);
  const rows = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, u.id)).orderBy(desc(schema.notifications.createdAt)).limit(50);
  return json({ notifications: rows, unread: rows.filter((r) => !r.readAt).length });
}
export async function POST() {
  const u = await apiUser();
  if (!u) return json({ error: "unauthenticated" }, 401);
  await markRead(u.id);
  return json({ ok: true });
}
