import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Card, DynIcon, Empty, KV, PageHeader, Tabs } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { Feed } from "@/components/feed";
import { EventCard } from "@/components/event-card";
import { joinSpecialization } from "@/app/actions/member";
import { audienceLabel } from "@/server/services/eligibility";
import { eventIdsForMember } from "@/server/services/events";
import { canView } from "@/server/services/community";
import { ADMISSION, CLUB_KIND } from "@/lib/labels";

export default async function ClubPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab = "about" } = await searchParams;
  const user = await requireUser();
  const access = await getAccess(user.id);
  const [club] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, id));
  if (!club) notFound();
  if (!(await canView(access, "club", id))) return <Empty title="هذه الصفحة متاحة لأعضاء النادي" hint="يمكنك طلب الانضمام من صفحة «مجتمعاتي وأنديتي»" icon="Lock" action={<Link className="btn-primary" href="/app/clubs">الأندية</Link>} />;
  const specs = await db.select().from(schema.specializations).where(and(eq(schema.specializations.clubId, id), eq(schema.specializations.active, true))).orderBy(asc(schema.specializations.sortOrder));
  const mySpecs = await db.select().from(schema.specializationMembers).where(eq(schema.specializationMembers.userId, user.id));
  const counts = specs.length ? await db.select({ id: schema.specializationMembers.specializationId, c: sql<number>`count(*)::int` }).from(schema.specializationMembers)
    .where(and(inArray(schema.specializationMembers.specializationId, specs.map((s) => s.id)), eq(schema.specializationMembers.status, "active"))).groupBy(schema.specializationMembers.specializationId) : [];
  const evIds = await eventIdsForMember(user.id);
  const clubEvents = evIds.length ? await db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events).leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId))
    .where(and(inArray(schema.events.id, evIds), sql`exists (select 1 from event_targets t where t.event_id = ${schema.events.id} and t.target_type='club' and t.target_id=${id})`)).orderBy(asc(schema.events.startAt)).limit(12) : [];

  return (
    <div>
      <div className="relative mb-6 overflow-hidden rounded-3xl p-6 text-white md:p-8" style={{ background: `linear-gradient(135deg, ${club.color}, #0B1F3A)` }}>
        <div className="dots absolute inset-0 opacity-40" />
        <div className="relative"><Badge className="bg-white/15 text-white">{CLUB_KIND[club.kind]}</Badge><h1 className="mt-2 text-3xl font-bold">{club.name}</h1><p className="mt-2 max-w-2xl text-white/80">{club.description}</p></div>
      </div>
      <Tabs active={tab} tabs={[
        { key: "about", label: "عن النادي", href: `?tab=about` }, { key: "specs", label: "المجالات التخصصية", href: `?tab=specs`, count: specs.length },
        { key: "events", label: "الفعاليات", href: `?tab=events`, count: clubEvents.length }, { key: "feed", label: "المجتمع", href: `?tab=feed` },
      ]} />
      {tab === "about" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="الأهداف"><p className="whitespace-pre-line text-sm leading-7">{club.goals || "—"}</p></Card>
          <Card title="معلومات العضوية"><KV items={[["الفئة المستهدفة", audienceLabel({ gender: club.targetGender, minAge: club.minAge, maxAge: club.maxAge })], ["طريقة القبول", ADMISSION[club.admissionMethod]], ["شروط العضوية", club.membershipConditions], ["الطاقة الاستيعابية", club.capacity ? String(club.capacity) : "غير محددة"]]} /></Card>
        </div>
      )}
      {tab === "specs" && (specs.length === 0 ? <Empty title="لا توجد مجالات بعد" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {specs.map((s) => {
            const mine = mySpecs.find((m) => m.specializationId === s.id && m.status !== "ended");
            return (
              <div key={s.id} className="card flex flex-col p-5">
                <div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-6" /></span>
                  <div><Link href={`/app/specializations/${s.id}`} className="font-bold hover:text-brand-600">{s.name}</Link><div className="text-xs text-muted">{counts.find((c) => c.id === s.id)?.c ?? 0} عضو</div></div></div>
                <p className="mt-3 line-clamp-3 flex-1 text-sm text-muted">{s.description}</p>
                {s.joinConditions && <p className="mt-2 text-xs text-muted">الشروط: {s.joinConditions}</p>}
                <div className="mt-4">{mine ? <Link href={`/app/specializations/${s.id}`} className="btn-outline w-full">{mine.status === "active" ? "دخول المجال" : "طلبك بانتظار الموافقة"}</Link>
                  : <ActionForm action={joinSpecialization}><input type="hidden" name="specializationId" value={s.id} /><Submit className="btn-teal w-full">انضم إلى المجال</Submit></ActionForm>}</div>
              </div>);
          })}
        </div>
      ))}
      {tab === "events" && (clubEvents.length === 0 ? <Empty title="لا توجد فعاليات للنادي حالياً" icon="CalendarDays" /> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{clubEvents.map(({ e, t }) => <EventCard key={e.id} e={e} t={t} href={`/app/events/${e.id}`} />)}</div>
      ))}
      {tab === "feed" && <div className="max-w-3xl"><Feed access={access} scopeType="club" scopeId={id} /></div>}
    </div>
  );
}
