import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { upcomingEventsFor, myRegistrations } from "@/server/services/member";
import { eventIdsForMember } from "@/server/services/events";
import { Badge, Empty, PageHeader, Tabs, statusTone, TableWrap } from "@/components/ui";
import { EventCard } from "@/components/event-card";
import Link from "next/link";
import { REG_STATUS } from "@/lib/labels";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "الفعاليات" };

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ tab?: string; type?: string }> }) {
  const { tab = "upcoming", type } = await searchParams;
  const user = await requireUser();
  const [upcoming, regs, types] = await Promise.all([upcomingEventsFor(user.id, 60), myRegistrations(user.id), db.select().from(schema.eventTypes).where(eq(schema.eventTypes.active, true)).orderBy(schema.eventTypes.sortOrder)]);
  const ids = await eventIdsForMember(user.id);
  const past = ids.length ? await db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events).leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId))
    .where(and(inArray(schema.events.id, ids), lt(schema.events.endAt, new Date()))).orderBy(desc(schema.events.startAt)).limit(30) : [];
  const shown = (tab === "past" ? past : upcoming).filter((x) => !type || x.e.typeId === type);
  const activeRegs = regs.filter((r) => r.r.status !== "cancelled");

  return (
    <div>
      <PageHeader title="الفعاليات" subtitle="محاضرات وورش وبرامج وملتقيات موجهة لمجتمعك ومجموعات اهتمامك" />
      <Tabs active={tab} tabs={[{ key: "upcoming", label: "القادمة", href: "?tab=upcoming", count: upcoming.length }, { key: "mine", label: "تسجيلاتي", href: "?tab=mine", count: activeRegs.length }, { key: "past", label: "السابقة", href: "?tab=past" }]} />
      {tab !== "mine" && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <Link href={`?tab=${tab}`} className={`chip px-3 py-1 ${!type ? "bg-navy-900 text-white" : "bg-surface-2"}`}>الكل</Link>
            {types.map((t) => <Link key={t.id} href={`?tab=${tab}&type=${t.id}`} className={`chip px-3 py-1 ${type === t.id ? "bg-navy-900 text-white" : "bg-surface-2"}`}>{t.name}</Link>)}
          </div>
          {shown.length === 0 ? <Empty title="لا توجد فعاليات" icon="CalendarDays" /> : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map(({ e, t }) => <EventCard key={e.id} e={e} t={t} href={`/app/events/${e.id}`} regStatus={activeRegs.find((r) => r.e.id === e.id)?.r.status} />)}</div>
          )}
        </>
      )}
      {tab === "mine" && (activeRegs.length === 0 ? <Empty title="لم تسجل في أي فعالية بعد" icon="Ticket" /> : (
        <TableWrap><table className="table"><thead><tr><th>الفعالية</th><th>المكون</th><th>الموعد</th><th>الحالة</th></tr></thead><tbody>
          {activeRegs.map(({ r, e, comp }) => <tr key={r.id}><td><Link className="font-medium text-brand-600" href={`/app/events/${e.id}`}>{e.title}</Link></td><td>{comp?.title ?? "الفعالية كاملة"}</td><td>{fmtDateTime(comp?.startAt ?? e.startAt)}</td><td><Badge tone={statusTone(r.status)}>{REG_STATUS[r.status]}</Badge></td></tr>)}
        </tbody></table></TableWrap>
      ))}
    </div>
  );
}
