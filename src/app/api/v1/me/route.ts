import { json, apiUser } from "../_lib";
import { myClubs, mySpecializations, myGroups } from "@/server/services/member";
import { totalPoints, levelInfo } from "@/server/services/gamification";

/** GET /api/v1/me — ملف المستخدم الحالي وعضوياته ونقاطه */
export async function GET() {
  const u = await apiUser();
  if (!u) return json({ error: "unauthenticated" }, 401);
  const [clubs, specializations, groups, points] = await Promise.all([myClubs(u.id), mySpecializations(u.id), myGroups(u.id), totalPoints(u.id)]);
  return json({ user: { id: u.id, fullName: u.fullName, email: u.email }, clubs, specializations, groups, points, level: await levelInfo(points) });
}
