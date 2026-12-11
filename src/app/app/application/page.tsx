import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "طلب العضوية" };
export default async function ApplicationPage() {
  const user = await requireUser();
  const apps = await db.select({ a: schema.membershipApplications, s: schema.applicationStatuses }).from(schema.membershipApplications)
    .innerJoin(schema.applicationStatuses, eq(schema.applicationStatuses.key, schema.membershipApplications.statusKey))
    .where(eq(schema.membershipApplications.userId, user.id)).orderBy(desc(schema.membershipApplications.createdAt));
  if (!apps.length) return <Empty title="لا يوجد طلب عضوية" icon="ClipboardList" />;
  const statuses = await db.select().from(schema.applicationStatuses);
  const name = (k: string | null) => statuses.find((s) => s.key === k)?.name ?? k;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="طلب العضوية" />
      {await Promise.all(apps.map(async ({ a, s }) => {
        const hist = await db.select().from(schema.applicationHistory).where(eq(schema.applicationHistory.applicationId, a.id)).orderBy(desc(schema.applicationHistory.createdAt));
        return (
          <Card key={a.id} title={<>الحالة الحالية: <Badge color={s.color}>{s.name}</Badge></>}>
            <ol className="relative space-y-4 border-r-2 border-line pr-5">{hist.map((h) => (
              <li key={h.id} className="relative"><span className="absolute -right-[27px] top-1.5 size-3 rounded-full bg-brand-500" />
                <div className="text-sm font-medium">{name(h.toStatus)}</div><div className="text-xs text-muted">{fmtDateTime(h.createdAt)}</div>{h.note && <p className="mt-1 text-sm">{h.note}</p>}</li>))}</ol>
          </Card>);
      }))}
    </div>
  );
}
