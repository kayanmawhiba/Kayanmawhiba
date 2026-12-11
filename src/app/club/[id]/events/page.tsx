import Link from "next/link";
import { sql } from "drizzle-orm";
import { CalendarPlus, ClipboardCheck, Settings2 } from "lucide-react";
import { db } from "@/server/db";
import { requireClub } from "../guard";
import { clubEventCond } from "@/server/services/club-workspace";
import { Badge, Empty, PageHeader, Tabs, statusTone } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/utils";
import { EVENT_STATUS, EVENT_STRUCTURE } from "@/lib/labels";

export const metadata = { title: "فعاليات النادي" };

type Row = { id: string; title: string; status: string; structure: string; start_at: string | null; end_at: string | null; type: string | null; color: string | null;
  components: number; confirmed: number; pending: number; waitlisted: number; present: number; marked: number; first_comp: string | null; certs: number };

export default async function ClubEvents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "upcoming" } = await searchParams;
  const { access, club } = await requireClub(id);
  const now = new Date();
  const when = tab === "past" ? sql`e.status in ('published','closed') and coalesce(e.end_at, e.start_at) < ${now}`
    : tab === "drafts" ? sql`e.status = 'draft'`
    : sql`e.status = 'published' and (coalesce(e.end_at, e.start_at) >= ${now} or e.start_at is null)`;
  const events = (await db.execute(sql`
    select e.id, e.title, e.status, e.structure, e.start_at, e.end_at, t.name as type, t.color,
      (select count(*)::int from event_components ec where ec.event_id=e.id) components,
      (select count(distinct r.user_id)::int from registrations r where r.event_id=e.id and r.status='confirmed') confirmed,
      (select count(*)::int from registrations r where r.event_id=e.id and r.status='pending') pending,
      (select count(*)::int from registrations r where r.event_id=e.id and r.status='waitlisted') waitlisted,
      (select count(*)::int from attendance a join event_components ec on ec.id=a.component_id where ec.event_id=e.id and a.status in ('present','late')) present,
      (select count(*)::int from attendance a join event_components ec on ec.id=a.component_id where ec.event_id=e.id) marked,
      (select ec.id from event_components ec where ec.event_id=e.id order by abs(extract(epoch from (coalesce(ec.start_at, e.start_at, now()) - now()))) limit 1) first_comp,
      (select count(*)::int from certificates c where c.event_id=e.id) certs
    from events e left join event_types t on t.id=e.type_id
    where ${when} and ${clubEventCond(id)}
    order by e.start_at ${tab === "past" ? sql`desc` : sql`asc`} nulls last limit 100`)).rows as Row[];
  const canCreate = access.can("events.manage", { clubId: id });

  return (
    <div>
      <PageHeader title="الفعاليات والحضور" subtitle={`الفعاليات الموجهة إلى ${club.name} ومجالاته ومجموعاته`}
        actions={canCreate ? <Link href="/admin/events/new" className="btn-primary"><CalendarPlus className="size-4" />فعالية جديدة</Link> : undefined} />
      <Tabs active={tab} tabs={[{ key: "upcoming", label: "القادمة والجارية", href: "?tab=upcoming" }, { key: "past", label: "المنتهية", href: "?tab=past" }, { key: "drafts", label: "المسودات", href: "?tab=drafts" }]} />
      {events.length === 0 ? <Empty title={tab === "drafts" ? "لا توجد مسودات" : tab === "past" ? "لا توجد فعاليات منتهية" : "لا توجد فعاليات قادمة"} icon="CalendarDays"
        action={canCreate && tab !== "past" ? <Link href="/admin/events/new" className="btn-primary">أنشئ فعالية</Link> : undefined} /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {events.map((e) => {
            const rate = e.marked ? Math.round((e.present / e.marked) * 100) : null;
            return (
              <article key={e.id} className="card overflow-hidden">
                <div className="flex gap-4 p-4">
                  <div className="w-16 shrink-0 rounded-xl py-2 text-center text-white" style={{ background: e.color ?? club.color }}>
                    {e.start_at ? <><div className="text-2xl font-bold leading-none tabular-nums">{fmtDate(e.start_at, { day: "numeric" })}</div><div className="mt-1 text-[11px]">{fmtDate(e.start_at, { month: "short" })}</div></> : <div className="text-xs">بلا موعد</div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {e.type && <Badge tone="blue">{e.type}</Badge>}
                      <Badge tone="slate">{EVENT_STRUCTURE[e.structure]?.split(" ")[0]}{e.components > 1 ? ` · ${e.components} مكونات` : ""}</Badge>
                      {e.status !== "published" && <Badge tone={statusTone(e.status)}>{EVENT_STATUS[e.status]}</Badge>}
                    </div>
                    <h3 className="mt-1.5 font-semibold leading-snug">{e.title}</h3>
                    {e.start_at && <p className="text-xs text-muted">{fmtDate(e.start_at, { weekday: "long" })} · {fmtTime(e.start_at)}{e.end_at && fmtDate(e.end_at) !== fmtDate(e.start_at) ? ` حتى ${fmtDate(e.end_at)}` : ""}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-4 border-t border-line text-center text-xs">
                  <div className="p-2"><div className="text-base font-bold tabular-nums">{e.confirmed}</div><div className="text-muted">مؤكد</div></div>
                  <div className="p-2"><div className={`text-base font-bold tabular-nums ${e.pending ? "text-amber-600" : ""}`}>{e.pending}</div><div className="text-muted">بانتظار الموافقة</div></div>
                  <div className="p-2"><div className="text-base font-bold tabular-nums">{e.waitlisted}</div><div className="text-muted">انتظار</div></div>
                  <div className="p-2"><div className="text-base font-bold tabular-nums">{rate == null ? "—" : `${rate}%`}</div><div className="text-muted">الحضور</div></div>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-line p-3">
                  {e.first_comp && e.status !== "draft" && <Link href={`/club/${id}/events/${e.id}/attendance?comp=${e.first_comp}`} className="btn-teal btn-sm"><ClipboardCheck className="size-4" />رصد الحضور</Link>}
                  {e.pending > 0 && <Link href={`/club/${id}/requests?tab=events`} className="btn-outline btn-sm">مراجعة التسجيلات</Link>}
                  {e.certs > 0 && <Badge tone="green">{e.certs} شهادة</Badge>}
                  <Link href={`/admin/events/${e.id}`} className="btn-ghost btn-sm mr-auto"><Settings2 className="size-4" />التفاصيل والإدارة</Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
