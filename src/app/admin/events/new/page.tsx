import { eq } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { PageHeader } from "@/components/ui";
import { EventForm } from "@/components/admin/event-form";
import { scopedLists } from "@/server/services/scope-lists";

export const metadata = { title: "فعالية جديدة" };
export default async function NewEvent({ searchParams }: { searchParams: Promise<{ spec?: string; club?: string }> }) {
  const sp = await searchParams;
  const { access } = await requirePermission("events.manage");
  const [lists, types] = await Promise.all([scopedLists(access, "events.manage"), db.select().from(schema.eventTypes).where(eq(schema.eventTypes.active, true)).orderBy(schema.eventTypes.sortOrder)]);
  return <div className="max-w-4xl"><PageHeader back={{ href: "/admin/events", label: "الفعاليات" }} title="فعالية جديدة" subtitle="أنشئ الفعالية ثم أضف مكوناتها (محاضرات، ورش، لقاءات...)" />
    <EventForm types={types} clubs={lists.clubs} specs={lists.specs} groups={lists.groups} canAll={access.isPlatform("events.manage")} preset={sp.spec ? { type: "specialization", id: sp.spec } : sp.club ? { type: "club", id: sp.club } : undefined} /></div>;
}
