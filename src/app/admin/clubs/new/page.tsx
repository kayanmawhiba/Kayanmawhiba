import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { PageHeader } from "@/components/ui";
import { ClubForm } from "@/components/admin/club-form";
import { staffCandidates } from "@/server/services/staff-users";

export const metadata = { title: "مجتمع جديد" };
export default async function NewClub() {
  const { access } = await requirePermission("clubs.manage");
  if (!access.isPlatform("clubs.manage")) redirect("/admin/clubs");
  const [interests, users, ageGroups] = await Promise.all([db.select().from(schema.interests).where(eq(schema.interests.active, true)).orderBy(asc(schema.interests.sortOrder)), staffCandidates(), db.select().from(schema.ageGroups).where(eq(schema.ageGroups.active, true)).orderBy(asc(schema.ageGroups.sortOrder))]);
  return <div className="max-w-4xl"><PageHeader back={{ href: "/admin/clubs", label: "الأندية" }} title="إنشاء نادٍ أو مجتمع" /><ClubForm interests={interests} selected={[]} users={users} ageGroups={ageGroups} /></div>;
}
