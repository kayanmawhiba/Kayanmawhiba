import { json, apiUser } from "../_lib";
import { upcomingEventsFor, myRegistrations } from "@/server/services/member";

/** GET /api/v1/events — الفعاليات القادمة المتاحة للعضو وتسجيلاته */
export async function GET() {
  const u = await apiUser();
  if (!u) return json({ error: "unauthenticated" }, 401);
  const [upcoming, registrations] = await Promise.all([upcomingEventsFor(u.id, 50), myRegistrations(u.id)]);
  return json({ upcoming, registrations });
}
