import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { requireClub } from "../../../guard";
import { clubEventCond } from "@/server/services/club-workspace";
import { componentRoster, getEventFull } from "@/server/services/events";
import { Avatar, Badge, Empty, PageHeader } from "@/components/ui";
import { ActionForm, MarkAll, Submit } from "@/components/client";
import { saveAttendance, issueCertificatesAction } from "@/app/actions/admin/events";
import { fmtDate, fmtTime } from "@/lib/utils";
import { ATTEND_STATUS } from "@/lib/labels";

export const metadata = { title: "رصد الحضور" };

const TONES: Record<string, string> = {
  present: "peer-checked:bg-emerald-600 peer-checked:border-emerald-600",
  late: "peer-checked:bg-amber-500 peer-checked:border-amber-500",
  absent: "peer-checked:bg-red-600 peer-checked:border-red-600",
  excused: "peer-checked:bg-slate-500 peer-checked:border-slate-500",
};

export default async function ClubAttendance({ params, searchParams }: { params: Promise<{ id: string; eventId: string }>; searchParams: Promise<{ comp?: string }> }) {
  const { id, eventId } = await params;
  const { comp } = await searchParams;
  const { access } = await requireClub(id);
  if (!/^[0-9a-f-]{36}$/.test(eventId)) notFound();
  const inClub = (await db.execute(sql`select 1 from events e where e.id=${eventId} and ${clubEventCond(id)}`)).rows.length > 0;
  const ev = inClub ? await getEventFull(eventId) : null;
  if (!ev) notFound();
  const canMark = await access.canOnEvent("events.attendance", eventId);
  const canCerts = ev.certificateEnabled && (await access.canOnEvent("events.manage", eventId));
  const current = ev.components.find((c) => c.id === comp) ?? ev.components[0];
  if (!current) return <Empty title="لا توجد مكونات لهذه الفعالية" icon="Layers" />;
  const roster = await componentRoster(eventId, current.id);
  const marks = roster.length ? await db.select().from(schema.attendance).where(and(eq(schema.attendance.componentId, current.id), inArray(schema.attendance.userId, roster.map((r) => r.userId)))) : [];
  const status = new Map(marks.map((m) => [m.userId, m.status]));
  const seen = new Set<string>();
  const people = roster.filter((r) => !seen.has(r.userId) && seen.add(r.userId));
  const presentCount = marks.filter((m) => m.status === "present" || m.status === "late").length;
  const base = `/club/${id}/events/${eventId}/attendance`;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={{ href: `/club/${id}/events`, label: "الفعاليات" }} title="رصد الحضور" subtitle={ev.title} />
      {ev.components.length > 1 && (
        <nav className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {ev.components.map((c) => (
            <Link key={c.id} href={`${base}?comp=${c.id}`} scroll={false}
              className={`shrink-0 rounded-xl border px-3 py-2 text-sm ${c.id === current.id ? "border-navy-900 bg-navy-900 text-white dark:border-brand-600 dark:bg-brand-600" : "border-line bg-surface"}`}>
              <div className="font-medium">{c.title.length > 34 ? c.title.slice(0, 34) + "…" : c.title}</div>
              {c.startAt && <div className={`text-[11px] ${c.id === current.id ? "text-white/75" : "text-muted"}`}>{fmtDate(c.startAt, { day: "numeric", month: "short" })} · {fmtTime(c.startAt)}</div>}
            </Link>
          ))}
        </nav>
      )}
      <div className="card mb-4 flex flex-wrap items-center gap-3 p-4 text-sm">
        <div className="flex-1"><div className="font-semibold">{current.title}</div>
          <div className="text-xs text-muted">{current.startAt ? `${fmtDate(current.startAt, { weekday: "long", day: "numeric", month: "long" })} · ${fmtTime(current.startAt)}` : "بلا موعد"}{current.location ? ` · ${current.location}` : ""}</div></div>
        <Badge tone="blue">{people.length} مسجل</Badge>
        <Badge tone={marks.length ? "green" : "slate"}>{marks.length ? `حضر ${presentCount} من ${marks.length}` : "لم يُرصد بعد"}</Badge>
        {!current.attendanceRequired && <Badge tone="slate">الحضور غير محتسب</Badge>}
      </div>

      {people.length === 0 ? <Empty title="لا يوجد مسجلون مؤكدون في هذا المكون" icon="Users" /> : !canMark ? (
        <p className="card p-4 text-sm text-muted">ليست لديك صلاحية رصد الحضور لهذه الفعالية.</p>
      ) : (
        <ActionForm action={saveAttendance} className="space-y-3">
          <input type="hidden" name="eventId" value={eventId} /><input type="hidden" name="componentId" value={current.id} />
          <div className="flex flex-wrap gap-2"><MarkAll group="att" value="present" label="الجميع حاضر" /><MarkAll group="att" value="absent" label="الجميع غائب" /></div>
          <ul className="card divide-y divide-line">
            {people.map((p) => (
              <li key={p.userId} className="flex flex-wrap items-center gap-3 p-3">
                <Avatar name={p.name} size={36} />
                <span className="min-w-32 flex-1 font-medium">{p.name}</span>
                <fieldset className="flex gap-1.5" aria-label={`حضور ${p.name}`}>
                  {Object.entries(ATTEND_STATUS).map(([k, label]) => (
                    <label key={k} className="cursor-pointer">
                      <input type="radio" name={`att_${p.userId}`} value={k} defaultChecked={status.get(p.userId) === k} data-group="att" className="peer sr-only" />
                      <span className={`block rounded-lg border border-line px-3 py-2 text-sm transition peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500 ${TONES[k]}`}>{label}</span>
                    </label>
                  ))}
                </fieldset>
              </li>
            ))}
          </ul>
          <div className="sticky bottom-3 flex justify-end"><Submit className="btn-primary shadow-lg">حفظ الحضور</Submit></div>
        </ActionForm>
      )}

      {canCerts && (
        <div className="card mt-6 flex flex-wrap items-center gap-3 p-4 text-sm">
          <span className="flex-1 text-muted">إصدار الشهادات لمن بلغت نسبة حضوره {ev.certificateMinAttendance}% أو أكثر.</span>
          <ActionForm action={issueCertificatesAction}><input type="hidden" name="eventId" value={eventId} /><Submit className="btn-outline btn-sm">إصدار الشهادات</Submit></ActionForm>
        </div>
      )}
    </div>
  );
}
