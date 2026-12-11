import { asc } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { PageHeader } from "@/components/ui";
import { SpecForm } from "@/components/admin/spec-form";
import { staffCandidates } from "@/server/services/staff-users";

export default async function NewSpec({ searchParams }: { searchParams: Promise<{ club?: string }> }) {
  const { club } = await searchParams;
  const { access } = await requirePermission("specializations.manage");
  const clubs = (await db.select().from(schema.clubs).orderBy(asc(schema.clubs.sortOrder))).filter((c) => access.can("specializations.manage", { clubId: c.id }));
  const [interests, users] = await Promise.all([db.select().from(schema.interests).orderBy(asc(schema.interests.sortOrder)), staffCandidates()]);
  return <div className="max-w-4xl"><PageHeader back={{ href: "/admin/specializations", label: "المجالات" }} title="مجموعة اهتمام جديد" /><SpecForm clubs={clubs} interests={interests} selected={[]} users={users} defaultClub={club} /></div>;
}
