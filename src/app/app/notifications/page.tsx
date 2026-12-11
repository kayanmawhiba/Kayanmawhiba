import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { Bell, BellDot, Mail } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { DynIcon, Empty, PageHeader } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { readNotifications, respondGroupInvite } from "@/app/actions/member";
import { myGroups } from "@/server/services/member";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "الإشعارات" };

const TABS = [
  { key: "all", label: "الكل", icon: Bell },
  { key: "unread", label: "غير المقروءة", icon: BellDot },
  { key: "invites", label: "الدعوات", icon: Mail },
] as const;

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  const { tab: raw } = await searchParams;
  const tab = TABS.some((t) => t.key === raw) ? raw! : "all";
  const [items, groups] = await Promise.all([
    db.select().from(schema.notifications)
      .where(tab === "unread" ? and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)) : eq(schema.notifications.userId, user.id))
      .orderBy(desc(schema.notifications.createdAt)).limit(100),
    myGroups(user.id),
  ]);
  const invites = groups.filter((g) => g.gm.status === "invited");
  const unread = tab === "unread" ? items.length : items.filter((i) => !i.readAt).length;
  const counts: Record<string, number> = { unread, invites: invites.length };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="الإشعارات والدعوات" actions={unread > 0 && <ActionForm action={readNotifications} inlineMsg={false}><Submit className="btn-outline btn-sm">تعليم الكل كمقروء</Submit></ActionForm>} />
      <nav className="mb-5 flex gap-2 overflow-x-auto pb-1" aria-label="تصفية الإشعارات">
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <Link key={t.key} href={t.key === "all" ? "/app/notifications" : `/app/notifications?tab=${t.key}`} aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${active ? "bg-k-navy text-white shadow-sm dark:bg-k-blue" : "bg-surface text-muted ring-1 ring-line hover:text-fg"}`}>
              <t.icon className="size-4" />{t.label}
              {counts[t.key] ? <span className={`rounded-full px-1.5 text-[11px] ${active ? "bg-white/20" : "bg-k-orange/15 text-k-orange"}`}>{counts[t.key]}</span> : null}
            </Link>
          );
        })}
      </nav>

      {tab === "invites" ? (
        invites.length === 0 ? <Empty title="لا توجد دعوات جديدة" hint="ستظهر هنا دعوات الانضمام إلى المجموعات والفرق." icon="MailOpen" /> : (
          <ul className="space-y-3">{invites.map(({ g }) => (
            <li key={g.id} className="k-card flex flex-wrap items-center gap-3 p-4">
              <span className="k-icon size-12 bg-k-violet/10 text-k-violet"><DynIcon name="Users" className="size-6" /></span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">دعوة للانضمام إلى «{g.name}»</div>
                {g.description && <p className="line-clamp-2 text-sm text-muted">{g.description}</p>}
              </div>
              <div className="flex gap-2">
                <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="accept" /><Submit className="btn btn-sm bg-k-violet text-white hover:brightness-110" pendingText="...">قبول الدعوة</Submit></ActionForm>
                <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="decline" /><Submit className="btn-outline btn-sm" pendingText="...">اعتذار</Submit></ActionForm>
              </div>
            </li>))}</ul>
        )
      ) : items.length === 0 ? <Empty title={tab === "unread" ? "لا توجد إشعارات غير مقروءة" : "لا توجد إشعارات"} icon="BellOff" /> : (
        <ul className="k-card divide-y divide-line overflow-hidden">{items.map((n) => (
          <li key={n.id} className={`flex gap-3 p-4 ${n.readAt ? "" : "bg-k-blue/5"}`}>
            <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-k-orange"}`} />
            <div className="flex-1">{n.link ? <Link href={n.link} className="font-medium hover:text-k-blue">{n.title}</Link> : <span className="font-medium">{n.title}</span>}
              {n.body && <p className="text-sm text-muted">{n.body}</p>}<span className="text-xs text-muted">{fmtDateTime(n.createdAt)}</span></div>
          </li>))}</ul>
      )}
    </div>
  );
}
