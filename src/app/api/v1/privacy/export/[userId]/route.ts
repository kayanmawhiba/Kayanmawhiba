import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { audit } from "@/server/audit";

/** نسخة كاملة من البيانات الشخصية لعضو (حق الوصول وفق نظام حماية البيانات الشخصية).
 *  متاحة للعضو نفسه، أو لمن يملك صلاحية privacy.manage على مستوى المنصة. */
export async function GET(_: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if (user.id !== userId && !(await getAccess(user.id)).isPlatform("privacy.manage")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!u) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { passwordHash: _ph, failedLogins: _fl, lockedUntil: _lu, ...account } = u as typeof u & { failedLogins?: unknown; lockedUntil?: unknown };
  const [profile, guardians, consents, interests, apps, memberships, specs, groups, regs, att, diag, posts, comments, projects, ach, certs, points, badges, notes] = await Promise.all([
    db.select().from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, userId)),
    db.select().from(schema.guardians).where(eq(schema.guardians.memberUserId, userId)),
    db.select().from(schema.consents).where(eq(schema.consents.userId, userId)),
    db.select({ name: schema.interests.name }).from(schema.memberInterests).innerJoin(schema.interests, eq(schema.interests.id, schema.memberInterests.interestId)).where(eq(schema.memberInterests.userId, userId)),
    db.select().from(schema.membershipApplications).where(eq(schema.membershipApplications.userId, userId)),
    db.select().from(schema.memberships).where(eq(schema.memberships.userId, userId)),
    db.select().from(schema.specializationMembers).where(eq(schema.specializationMembers.userId, userId)),
    db.select().from(schema.groupMembers).where(eq(schema.groupMembers.userId, userId)),
    db.select().from(schema.registrations).where(eq(schema.registrations.userId, userId)),
    db.select().from(schema.attendance).where(eq(schema.attendance.userId, userId)),
    db.select().from(schema.diagnosticResults).where(eq(schema.diagnosticResults.userId, userId)),
    db.select().from(schema.posts).where(eq(schema.posts.authorId, userId)),
    db.select().from(schema.comments).where(eq(schema.comments.authorId, userId)),
    db.select().from(schema.projects).where(eq(schema.projects.ownerId, userId)),
    db.select().from(schema.achievements).where(eq(schema.achievements.userId, userId)),
    db.select().from(schema.certificates).where(eq(schema.certificates.userId, userId)),
    db.select().from(schema.pointTransactions).where(eq(schema.pointTransactions.userId, userId)),
    db.select().from(schema.userBadges).where(eq(schema.userBadges.userId, userId)),
    db.select().from(schema.dataRequests).where(eq(schema.dataRequests.userId, userId)),
  ]);
  await audit(user.id, "privacy.export", "user", userId);
  const body = { exportedAt: new Date().toISOString(), account, profile: profile[0] ?? null, guardians, consents, interests: interests.map((i) => i.name), applications: apps, memberships, specializations: specs, groups, registrations: regs, attendance: att, diagnosticResults: diag, posts, comments, projects, achievements: ach, certificates: certs, points, badges, dataRequests: notes };
  return new NextResponse(JSON.stringify(body, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="my-data-${userId.slice(0, 8)}.json"`, "Cache-Control": "no-store" } });
}
