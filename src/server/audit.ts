import { db, schema } from "./db";
import { clientIp } from "./auth";

export async function audit(actorId: string | null, action: string, entityType: string, entityId?: string | null, data: Record<string, unknown> = {}) {
  let ip: string | null = null;
  try { ip = await clientIp(); } catch { /* خارج سياق الطلب */ }
  await db.insert(schema.auditLogs).values({ actorId, action, entityType, entityId: entityId ?? null, data, ip });
}
