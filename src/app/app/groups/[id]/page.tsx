import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, Empty, Tabs } from "@/components/ui";
import { Feed } from "@/components/feed";
import { EventCard } from "@/components/event-card";
import { canView } from "@/server/services/community";
import { PROJECT_STATUS } from "@/lib/labels";

export default async function GroupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab = "feed" } = await searchParams;
  const user = await requireUser();
  const access = await getAccess(user.id);
  const [g] = await db.select().from(schema.groups).where(eq(schema.groups.id, id));
  if (!g) notFound();
  if (!(await canView(access, "group", id))) return <Empty title="هذه المجموعة لأعضائها فقط" icon="Lock" action={<Link href="/app/groups" className="btn-primary">مجموعاتي</Link>} />;
  const members = await db.select({ id: schema.users.id, name: schema.users.fullName, avatar: schema.users.avatarUrl, role: schema.groupMembers.role }).from(schema.groupMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId)).where(and(eq(schema.groupMembers.groupId, id), eq(schema.groupMembers.status, "active")));
  const scopes = await db.select().from(schema.groupScopes).where(eq(schema.groupScopes.groupId, id));
  const scopeNames = await Promise.all(scopes.map(async (s) => {
    const t = s.scopeType === "club" ? schema.clubs : schema.specializations;
    const [r] = await db.select({ name: t.name }).from(t).where(eq(t.id, s.scopeId));
    return r?.name;
  }));
  const projects = await db.select({ p: schema.projects, owner: schema.users.fullName }).from(schema.projects).innerJoin(schema.users, eq(schema.users.id, schema.projects.ownerId)).where(eq(schema.projects.groupId, id)).orderBy(desc(schema.projects.createdAt));
  const events = await db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events).leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId))
    .where(and(inArray(schema.events.status, ["published", "closed"]), sql`exists (select 1 from event_targets t where t.event_id=${schema.events.id} and t.target_type='group' and t.target_id=${id})`));

  return (
    <div>
      <div className="card mb-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><div className="flex flex-wrap gap-1.5">{scopeNames.filter(Boolean).map((n) => <Badge key={n} tone="blue">{n}</Badge>)}{scopes.length > 1 && <Badge tone="violet">مجموعة مشتركة</Badge>}</div>
            <h1 className="mt-2 text-2xl font-bold">{g.name}</h1><p className="mt-1 max-w-2xl text-muted">{g.description}</p></div>
          <div className="flex -space-x-2 space-x-reverse">{members.slice(0, 6).map((m) => <Avatar key={m.id} name={m.name} src={m.avatar} size={36} />)}{members.length > 6 && <span className="grid size-9 place-items-center rounded-full bg-surface-2 text-xs">+{members.length - 6}</span>}</div>
        </div>
        {g.goals && <div className="mt-4 rounded-xl bg-surface-2 p-3 text-sm"><span className="font-semibold">أهداف المجموعة: </span>{g.goals}</div>}
      </div>
      <Tabs active={tab} tabs={[{ key: "feed", label: "النقاش والإعلانات", href: "?tab=feed" }, { key: "projects", label: "المشروعات", href: "?tab=projects", count: projects.length }, { key: "events", label: "الفعاليات", href: "?tab=events", count: events.length }, { key: "members", label: "الأعضاء", href: "?tab=members", count: members.length }]} />
      {tab === "feed" && <div className="max-w-3xl"><Feed access={access} scopeType="group" scopeId={id} /></div>}
      {tab === "projects" && (projects.length === 0 ? <Empty title="لا توجد مشروعات" hint="أضف مشروع المجموعة من صفحة «مشاركاتي»" icon="Rocket" action={<Link href="/app/posts?tab=projects" className="btn-primary">إضافة مشروع</Link>} /> :
        <div className="grid gap-4 md:grid-cols-2">{projects.map(({ p, owner }) => <Card key={p.id} title={p.title} actions={<Badge tone="teal">{PROJECT_STATUS[p.status]}</Badge>}><p className="text-sm text-muted">{p.description}</p><p className="mt-2 text-xs text-muted">{owner}</p>{p.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="mt-1 block text-sm text-brand-600">{l.title || l.url}</a>)}</Card>)}</div>)}
      {tab === "events" && (events.length === 0 ? <Empty title="لا توجد فعاليات مرتبطة" icon="CalendarDays" /> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{events.map(({ e, t }) => <EventCard key={e.id} e={e} t={t} href={`/app/events/${e.id}`} />)}</div>)}
      {tab === "members" && <div className="card divide-y divide-line">{members.map((m) => <div key={m.id} className="flex items-center gap-3 p-3"><Avatar name={m.name} src={m.avatar} size={36} /><span className="flex-1 text-sm font-medium">{m.name}</span>{m.role === "leader" && <Badge tone="amber">القائد</Badge>}</div>)}</div>}
    </div>
  );
}
