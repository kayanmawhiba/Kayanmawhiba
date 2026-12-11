import { asc } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { PageHeader } from "@/components/ui";
import { GroupForm } from "@/components/admin/group-form";
import { scopedLists } from "@/server/services/scope-lists";

export default async function NewGroup({ searchParams }: { searchParams: Promise<{ spec?: string }> }) {
  const { spec } = await searchParams;
  const { access } = await requirePermission("groups.manage");
  const lists = await scopedLists(access, "groups.manage");
  const users = await db.select({ id: schema.users.id, fullName: schema.users.fullName }).from(schema.users).orderBy(asc(schema.users.fullName)).limit(1000);
  return <div className="max-w-4xl"><PageHeader back={{ href: "/admin/groups", label: "المجموعات" }} title="مجموعة جديدة" /><GroupForm specs={lists.specs} clubs={lists.clubs} selSpecs={spec ? [spec] : []} selClubs={[]} users={users} /></div>;
}
