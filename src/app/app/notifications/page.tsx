import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Empty, PageHeader } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { readNotifications } from "@/app/actions/member";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "الإشعارات" };
export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, user.id)).orderBy(desc(schema.notifications.createdAt)).limit(100);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="الإشعارات" actions={items.some((i) => !i.readAt) && <ActionForm action={readNotifications} inlineMsg={false}><Submit className="btn-outline btn-sm">تعليم الكل كمقروء</Submit></ActionForm>} />
      {items.length === 0 ? <Empty title="لا توجد إشعارات" icon="BellOff" /> : (
        <ul className="card divide-y divide-line">{items.map((n) => (
          <li key={n.id} className={`flex gap-3 p-4 ${n.readAt ? "" : "bg-brand-50/60 dark:bg-brand-500/5"}`}>
            <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-accent"}`} />
            <div className="flex-1">{n.link ? <Link href={n.link} className="font-medium hover:text-brand-600">{n.title}</Link> : <span className="font-medium">{n.title}</span>}
              {n.body && <p className="text-sm text-muted">{n.body}</p>}<span className="text-xs text-muted">{fmtDateTime(n.createdAt)}</span></div>
          </li>))}</ul>
      )}
    </div>
  );
}
