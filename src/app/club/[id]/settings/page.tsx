import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireClub } from "../guard";
import { staffCandidates } from "@/server/services/staff-users";
import { PageHeader } from "@/components/ui";
import { ClubForm } from "@/components/admin/club-form";

export const metadata = { title: "إعدادات النادي" };

export default async function ClubSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access, club } = await requireClub(id);
  if (!access.can("clubs.manage", { clubId: id })) notFound();
  const [[settings], interests, selected, users, ageGroups] = await Promise.all([
    db.select().from(schema.clubSettings).where(eq(schema.clubSettings.clubId, id)),
    db.select().from(schema.interests).orderBy(asc(schema.interests.sortOrder)),
    db.select().from(schema.clubInterests).where(eq(schema.clubInterests.clubId, id)),
    staffCandidates(),
    db.select().from(schema.ageGroups).where(eq(schema.ageGroups.active, true)),
  ]);
  return (
    <div className="max-w-4xl">
      <PageHeader title="إعدادات النادي" subtitle="الهوية والجمهور المستهدف وسياسات العضوية والنشر" />
      <ClubForm club={club} settings={settings} interests={interests} selected={selected.map((x) => x.interestId)} users={users} ageGroups={ageGroups} />
    </div>
  );
}
