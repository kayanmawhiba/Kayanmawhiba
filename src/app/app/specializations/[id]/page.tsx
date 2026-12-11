import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray, sql, desc } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, DynIcon, Empty, Tabs } from "@/components/ui";
import { Feed } from "@/components/feed";
import { EventCard } from "@/components/event-card";
import { canView } from "@/server/services/community";
import { eventIdsForMember } from "@/server/services/events";
import { PROJECT_STATUS } from "@/lib/labels";

export default async function SpecPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab = "about" } = await searchParams;
  const user = await requireUser();
  const access = await getAccess(user.id);
  const [row] = await db.select({ s: schema.specializations, club: schema.clubs, sup: schema.users.fullName }).from(schema.specializations)
    .innerJoin(schema.clubs, eq(schema.clubs.id, schema.specializations.clubId)).leftJoin(schema.users, eq(schema.users.id, schema.specializations.supervisorUserId))
    .where(eq(schema.specializations.id, id));
  if (!row) notFound();
  const { s, club } = row;
  if (!(await canView(access, "specialization", id))) return <Empty title="هذه الصفحة متاحة لأعضاء المجال" hint="انضم إلى المجال من صفحة النادي" icon="Lock" action={<Link className="btn-primary" href="/app/specializations">المجالات</Link>} />;
  const groupIds = (await db.select({ id: schema.groupScopes.groupId }).from(schema.groupScopes).where(and(eq(schema.groupScopes.scopeType, "specialization"), eq(schema.groupScopes.scopeId, id)))).map((x) => x.id);
  const groups = groupIds.length ? await db.select({ g: schema.groups, leader: schema.users.fullName }).from(schema.groups).leftJoin(schema.users, eq(schema.users.id, schema.groups.leaderUserId)).where(and(inArray(schema.groups.id, groupIds), eq(schema.groups.active, true))) : [];
  const myG = new Set((await db.select({ id: schema.groupMembers.groupId }).from(schema.groupMembers).where(and(eq(schema.groupMembers.userId, user.id), eq(schema.groupMembers.status, "active")))).map((x) => x.id));
  const gCounts = groupIds.length ? await db.select({ id: schema.groupMembers.groupId, c: sql<number>`count(*)::int` }).from(schema.groupMembers).where(and(inArray(schema.groupMembers.groupId, groupIds), eq(schema.groupMembers.status, "active"))).groupBy(schema.groupMembers.groupId) : [];
  const evIds = await eventIdsForMember(user.id);
  const events = evIds.length ? await db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events).leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId))
    .where(and(inArray(schema.events.id, evIds), sql`exists (select 1 from event_targets t where t.event_id=${schema.events.id} and t.target_type='specialization' and t.target_id=${id})`)).orderBy(asc(schema.events.startAt)) : [];
  const members = await db.select({ id: schema.users.id, name: schema.users.fullName, avatar: schema.users.avatarUrl }).from(schema.specializationMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.specializationMembers.userId)).where(and(eq(schema.specializationMembers.specializationId, id), eq(schema.specializationMembers.status, "active"))).limit(60);
  const projects = await db.select({ p: schema.projects, owner: schema.users.fullName }).from(schema.projects).innerJoin(schema.users, eq(schema.users.id, schema.projects.ownerId))
    .where(eq(schema.projects.specializationId, id)).orderBy(desc(schema.projects.createdAt)).limit(20);

  return (
    <div>
      <div className="relative mb-6 overflow-hidden rounded-3xl p-6 text-white md:p-8" style={{ background: `linear-gradient(135deg, ${s.color}, #0B1F3A)` }}>
        <div className="dots absolute inset-0 opacity-40" />
        <div className="relative flex items-center gap-4">
          <span className="grid size-16 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25"><DynIcon name={s.icon} className="size-8" /></span>
          <div><Link href={`/app/clubs/${club.id}`} className="text-sm text-white/75 hover:text-white">{club.name}</Link><h1 className="text-3xl font-bold">{s.name}</h1>{row.sup && <p className="text-sm text-white/75">المشرف: {row.sup}</p>}</div>
        </div>
      </div>
      <Tabs active={tab} tabs={[
        { key: "about", label: "نظرة عامة", href: "?tab=about" }, { key: "groups", label: "المجموعات", href: "?tab=groups", count: groups.length },
        { key: "events", label: "الفعاليات", href: "?tab=events", count: events.length }, { key: "projects", label: "المشروعات", href: "?tab=projects", count: projects.length },
        { key: "feed", label: "النقاشات", href: "?tab=feed" }, { key: "members", label: "الأعضاء", href: "?tab=members", count: members.length },
      ]} />
      {tab === "about" && <div className="grid gap-6 md:grid-cols-2"><Card title="عن المجال"><p className="whitespace-pre-line text-sm leading-7">{s.description}</p></Card><Card title="الأهداف"><p className="whitespace-pre-line text-sm leading-7">{s.goals || "—"}</p>{s.joinConditions && <p className="mt-3 text-sm text-muted">شروط الانضمام: {s.joinConditions}</p>}</Card></div>}
      {tab === "groups" && (groups.length === 0 ? <Empty title="لا توجد مجموعات في هذا المجال بعد" icon="UsersRound" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{groups.map(({ g, leader }) => (
          <div key={g.id} className="card p-5"><div className="flex items-center justify-between"><h3 className="font-semibold">{g.name}</h3>{myG.has(g.id) && <Badge tone="green">عضو</Badge>}</div>
            <p className="mt-2 line-clamp-2 text-sm text-muted">{g.description}</p><div className="mt-3 text-xs text-muted">القائد: {leader ?? "—"} · {gCounts.find((c) => c.id === g.id)?.c ?? 0} عضو</div>
            {myG.has(g.id) && <Link href={`/app/groups/${g.id}`} className="btn-outline btn-sm mt-3">دخول المجموعة</Link>}</div>))}</div>
      ))}
      {tab === "events" && (events.length === 0 ? <Empty title="لا توجد فعاليات لهذا المجال" icon="CalendarDays" /> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{events.map(({ e, t }) => <EventCard key={e.id} e={e} t={t} href={`/app/events/${e.id}`} />)}</div>)}
      {tab === "projects" && (projects.length === 0 ? <Empty title="لا توجد مشروعات بعد" hint="أضف مشروعك من صفحة «مشاركاتي»" icon="Rocket" /> : (
        <div className="grid gap-4 md:grid-cols-2">{projects.map(({ p, owner }) => <div key={p.id} className="card p-5"><div className="flex justify-between"><h3 className="font-semibold">{p.title}</h3><Badge tone="teal">{PROJECT_STATUS[p.status]}</Badge></div><p className="mt-2 text-sm text-muted line-clamp-3">{p.description}</p><p className="mt-2 text-xs text-muted">{owner}</p></div>)}</div>
      ))}
      {tab === "feed" && <div className="max-w-3xl"><Feed access={access} scopeType="specialization" scopeId={id} /></div>}
      {tab === "members" && <div className="card grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 lg:grid-cols-6">{members.map((m) => <div key={m.id} className="flex flex-col items-center gap-2 text-center"><Avatar name={m.name} src={m.avatar} size={52} /><span className="text-xs font-medium">{m.name.split(" ").slice(0, 2).join(" ")}</span></div>)}</div>}
    </div>
  );
}
