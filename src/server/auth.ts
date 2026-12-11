import { cookies, headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "./db";

export const SESSION_COOKIE = "kayan_session";
const SESSION_DAYS = 14;
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 11);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "كلمة المرور يجب ألا تقل عن 8 أحرف";
  if (!/[A-Za-z؀-ۿ]/.test(pw) || !/\d/.test(pw)) return "كلمة المرور يجب أن تحتوي على حروف وأرقام";
  return null;
}

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(schema.sessions).values({
    id: sha(token), userId, expiresAt, userAgent: h.get("user-agent")?.slice(0, 300), ip: await clientIp(),
  });
  await db.update(schema.users).set({ lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, userId));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt, secure: process.env.COOKIE_SECURE === "true",
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(schema.sessions).where(eq(schema.sessions.id, sha(token)));
  jar.delete(SESSION_COOKIE);
}

export type LoginResult = { ok: true; userId: string } | { ok: false; error: string };

export async function attemptLogin(email: string, password: string): Promise<LoginResult> {
  const [user] = await db.select().from(schema.users).where(sql`lower(${schema.users.email}) = ${email.trim().toLowerCase()}`).limit(1);
  const generic = "البريد الإلكتروني أو كلمة المرور غير صحيحة";
  if (!user || user.status === "deleted") {
    await bcrypt.compare(password, "$2a$11$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva"); // توحيد زمن الاستجابة
    return { ok: false, error: generic };
  }
  if (user.lockedUntil && user.lockedUntil > new Date())
    return { ok: false, error: "تم إيقاف تسجيل الدخول مؤقتاً بسبب محاولات متكررة. حاول بعد قليل." };
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    const failed = user.failedLogins + 1;
    await db.update(schema.users).set({
      failedLogins: failed,
      lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
    }).where(eq(schema.users.id, user.id));
    return { ok: false, error: generic };
  }
  if (user.status === "suspended") return { ok: false, error: "الحساب معلّق. يرجى التواصل مع إدارة المنصة." };
  await createSession(user.id);
  return { ok: true, userId: user.id };
}

export type SessionUser = typeof schema.users.$inferSelect & {
  profile: typeof schema.memberProfiles.$inferSelect | null;
};

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ user: schema.users, profile: schema.memberProfiles })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .leftJoin(schema.memberProfiles, eq(schema.memberProfiles.userId, schema.users.id))
    .where(and(eq(schema.sessions.id, sha(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row || row.user.status !== "active") return null;
  return { ...row.user, profile: row.profile };
});

export async function requireUser(): Promise<SessionUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}
