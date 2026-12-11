import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { Crown, FileUp, Info, ListChecks, Lock, UsersRound } from "lucide-react";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Avatar, Badge, DynIcon, KV } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { Feed } from "@/components/feed";
import { joinSpecialization, leaveSpecialization } from "@/app/actions/member";
import { makePrimaryGroup } from "@/app/actions/plans";
import { canView, scopeCtx } from "@/server/services/community";
import { eventIdsForMember } from "@/server/services/events";
import { groupCalendar, groupKpis, groupPlans, groupStaff } from "@/server/services/structure";
import { EventCoverCard, KEmpty, KSection } from "@/components/member/home";
import { KTabs, ProgressBar, ResourceList, Stat } from "@/components/member/kayan";
import { MonthCalendar, PlanBoard } from "@/components/member/plan";
import { PROJECT_STATUS, STAFF_ROLE } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [s] = await db.select({ name: schema.specializations.name }).from(schema.specializations).where(eq(schema.specializations.id, id));
  return { title: s?.name ?? "مجموعة اهتمام" };
}

export default async function GroupWorkspace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; m?: string }> }) {
  const { id } = await params;
  const { tab = "overview", m } = await searchParams;
  const user = await requireUser();
  const access = await getAccess(user.id);
  const [row] = await db.select({ s: schema.specializations, club: schema.clubs }).from(schema.specializations)
    .innerJoin(schema.clubs, eq(schema.clubs.id, schema.specializations.clubId)).where(eq(schema.specializations.id, id));
  if (!row || (!row.s.active && !access.isPlatform)) notFound();
  const { s, club } = row;
  const ctx = await scopeCtx("specialization", id);
  const [myRow] = await db.select().from(schema.specializationMembers).where(and(eq(schema.specializationMembers.specializationId, id), eq(schema.specializationMembers.userId, user.id)));
  const isMember = myRow?.status === "active";
  const full = isMember || (await canView(access, "specialization", id));
  const canEditPlan = access.can("plans.manage", ctx);
  const isStaff = canEditPlan || access.can("members.view", ctx);
  const [staff, kpis] = await Promise.all([groupStaff(id), groupKpis(id)]);
  const supervisor = staff.find((x) => x.role === "supervisor");

  const hero = (
    <section className="relative mb-6 overflow-hidden rounded-[1.75rem] text-white shadow-[0_20px_40px_-24px_rgba(20,43,85,.8)]" style={{ background: `linear-gradient(135deg, ${s.color} 0%, color-mix(in srgb, ${s.color} 45%, #142B55) 60%, #142B55 100%)` }}>
      <div className="k-geo absolute inset-0 opacity-25" aria-hidden />
      <div className="relative grid gap-5 p-6 md:grid-cols-[1fr_auto] md:items-end md:p-8">
        <div className="flex min-w-0 items-start gap-4">
          <span className="k-glass grid size-16 shrink-0 place-items-center rounded-2xl md:size-20"><DynIcon name={s.icon} className="size-8 md:size-10" /></span>
          <div className="min-w-0">
            <Link href={`/app/communities/${club.id}`} className="text-sm text-white/80 hover:text-white">{club.name} ← مجموعة اهتمام</Link>
            <h1 className="text-3xl font-extrabold md:text-4xl">{s.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              {supervisor && <span className="flex items-center gap-1.5 rounded-full bg-white/15 py-0.5 pl-3 pr-0.5"><Avatar name={supervisor.name} src={supervisor.avatar} size={24} />المشرف: {supervisor.name}</span>}
              {myRow?.isPrimary && isMember && <span className="inline-flex items-center gap-1 rounded-full bg-k-orange px-2.5 py-0.5 text-xs font-bold text-k-navy"><Crown className="size-3.5" />مجموعتي الرئيسية</span>}
              {myRow?.status === "pending" && <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-amber-700">طلبك قيد المراجعة</span>}
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <div className="k-glass rounded-2xl px-4 py-3 text-center"><div className="text-2xl font-extrabold tabular-nums">{kpis.members}</div><div className="text-xs text-white/80">عضو</div></div>
          <div className="k-glass rounded-2xl px-4 py-3 text-center"><div className="text-2xl font-extrabold tabular-nums">{kpis.events}</div><div className="text-xs text-white/80">فعالية</div></div>
        </div>
      </div>
    </section>
  );

  /* ───── غير عضو: صفحة تعريفية مع طلب الانضمام ───── */
  if (!full) {
    const [inCommunity] = await db.select().from(schema.memberships).where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.clubId, club.id), eq(schema.memberships.status, "active")));
    const canJoin = !!inCommunity && club.interestGroupsEnabled && s.joinPolicy !== "assigned" && myRow?.status !== "pending";
    return (
      <div>
        {hero}
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <KSection title="عن المجموعة" icon="Info"><p className="whitespace-pre-line leading-8">{s.description}</p>{s.goals && <><h3 className="mt-4 font-bold">الأهداف</h3><p className="mt-1 whitespace-pre-line text-sm leading-7 text-muted">{s.goals}</p></>}</KSection>
          <KSection title="الانضمام" icon="UserPlus" iconColor="text-k-teal">
            <KV items={[["شروط الانضمام", s.joinConditions || "لا شروط خاصة"], ["الطاقة الاستيعابية", s.capacity ? `${kpis.members} / ${s.capacity}` : "غير محددة"]]} />
            {canJoin ? (
              <ActionForm action={joinSpecialization} className="mt-4"><input type="hidden" name="specializationId" value={s.id} /><Submit className="btn w-full bg-k-teal text-white hover:brightness-110">اطلب الانضمام إلى المجموعة</Submit></ActionForm>
            ) : (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-k-blue/5 p-3 text-sm"><Info className="mt-0.5 size-4 shrink-0 text-k-blue" />
                {myRow?.status === "pending" ? "طلبك بانتظار موافقة المشرف." : !inCommunity ? `مجموعات الاهتمام متاحة لأعضاء ${club.name}. يمكنك المشاركة في الفعاليات المفتوحة التي تسمح بها إدارة النادي.` : s.joinPolicy === "assigned" ? "يُسند الأعضاء لهذه المجموعة من قبل مشرفها." : "الانضمام غير متاح حالياً."}</p>
            )}
            <p className="mt-3 text-xs text-muted">الانضمام إلى مجموعة لا يغيّر مجتمع عضويتك، ويمكنك الانضمام إلى أكثر من مجموعة.</p>
          </KSection>
        </div>
      </div>
    );
  }

  /* ───── مساحة عمل المجموعة ───── */
  const sc = await scopeIds(id);
  const evIds = isStaff ? null : await eventIdsForMember(user.id);
  const evWhere = and(sql`exists (select 1 from event_targets t where t.event_id = ${schema.events.id} and t.target_type = 'specialization' and t.target_id = ${id})`, sql`${schema.events.status} in ('published','closed')`,
    evIds ? (evIds.length ? inArray(schema.events.id, evIds) : sql`false`) : undefined);
  const [plans, events, members, projects, library, teams, tasks, achievements] = await Promise.all([
    groupPlans(id, { includeHidden: canEditPlan }),
    db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events).leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId)).where(evWhere).orderBy(desc(schema.events.startAt)).limit(30),
    db.select({ id: schema.users.id, name: schema.users.fullName, avatar: schema.users.avatarUrl, primary: schema.specializationMembers.isPrimary, joined: schema.specializationMembers.joinedAt }).from(schema.specializationMembers)
      .innerJoin(schema.users, eq(schema.users.id, schema.specializationMembers.userId)).where(and(eq(schema.specializationMembers.specializationId, id), eq(schema.specializationMembers.status, "active"))).orderBy(asc(schema.users.fullName)),
    db.select({ p: schema.projects, owner: schema.users.fullName }).from(schema.projects).innerJoin(schema.users, eq(schema.users.id, schema.projects.ownerId)).where(eq(schema.projects.specializationId, id)).orderBy(desc(schema.projects.updatedAt)).limit(30),
    db.select().from(schema.libraryItems).where(or(and(eq(schema.libraryItems.scopeType, "specialization"), eq(schema.libraryItems.scopeId, id)), sc.length ? and(eq(schema.libraryItems.scopeType, "group"), inArray(schema.libraryItems.scopeId, sc)) : sql`false`)).orderBy(desc(schema.libraryItems.createdAt)),
    sc.length ? db.select({ g: schema.groups, leader: schema.users.fullName, n: sql<number>`(select count(*)::int from group_members gm where gm.group_id = ${schema.groups.id} and gm.status = 'active')`, mine: sql<boolean>`exists (select 1 from group_members gm where gm.group_id = ${schema.groups.id} and gm.user_id = ${user.id} and gm.status = 'active')` })
      .from(schema.groups).leftJoin(schema.users, eq(schema.users.id, schema.groups.leaderUserId)).where(and(inArray(schema.groups.id, sc), eq(schema.groups.active, true))) : Promise.resolve([]),
    db.execute<{ component_id: string; event_id: string; title: string; event_title: string; end_at: string | null; submitted: boolean }>(sql`
      select c.id component_id, e.id event_id, c.title, e.title event_title, c.end_at,
        exists (select 1 from assignment_submissions sb where sb.component_id = c.id and sb.user_id = ${user.id}) submitted
      from event_components c join events e on e.id = c.event_id join event_targets t on t.event_id = e.id and t.target_type = 'specialization' and t.target_id = ${id}
      where c.assignment is not null and c.assignment <> '' and e.status in ('published','closed') order by c.end_at nulls last limit 30`),
    db.select({ a: schema.achievements, name: schema.users.fullName }).from(schema.achievements).innerJoin(schema.users, eq(schema.users.id, schema.achievements.userId))
      .innerJoin(schema.specializationMembers, and(eq(schema.specializationMembers.userId, schema.achievements.userId), eq(schema.specializationMembers.specializationId, id), eq(schema.specializationMembers.status, "active")))
      .where(eq(schema.achievements.status, "verified")).orderBy(desc(schema.achievements.createdAt)).limit(12),
  ]);
  const calendar = tab === "calendar" ? await groupCalendar(id, new Date(Date.now() - 400 * 86400_000)) : [];
  const upcoming = events.filter(({ e }) => e.status === "published" && (e.endAt ?? e.startAt ?? new Date(0)) >= new Date()).reverse();
  const myPlanItems = plans.flatMap((p) => p.flat).filter((x) => x.ownerUserId === user.id && x.status !== "done");
  const activePlan = plans.find((p) => p.plan.status === "active") ?? plans[0];
  const memberOpts = [...staff.map((x) => ({ id: x.user_id, name: `${x.name} (${STAFF_ROLE[x.role] ?? x.role})` })), ...members.filter((x) => !staff.some((st) => st.user_id === x.id)).map((x) => ({ id: x.id, name: x.name }))];
  const eventOpts = events.map(({ e }) => ({ id: e.id, name: e.title }));

  return (
    <div>
      {hero}
      <KTabs active={tab} tabs={[
        { key: "overview", label: "نظرة عامة", icon: "LayoutGrid" }, { key: "plan", label: "الخطة", icon: "ListChecks", count: plans.length },
        { key: "calendar", label: "التقويم", icon: "CalendarRange" }, { key: "events", label: "الفعاليات", icon: "CalendarDays", count: events.length },
        { key: "projects", label: "المشروعات", icon: "Rocket", count: projects.length }, { key: "tasks", label: "المهام والتحديات", icon: "Target", count: tasks.rows.filter((t) => !t.submitted).length + myPlanItems.length },
        { key: "feed", label: "النقاشات", icon: "MessagesSquare" }, { key: "library", label: "المكتبة", icon: "LibraryBig", count: library.length },
        { key: "achievements", label: "الإنجازات", icon: "Award", count: achievements.length }, { key: "members", label: "الأعضاء والفريق", icon: "UsersRound", count: members.length },
        { key: "reports", label: "المؤشرات", icon: "ChartColumn" },
      ]} />

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <KSection title="عن المجموعة" icon="Info">
              <p className="whitespace-pre-line leading-8">{s.description || "—"}</p>
              {s.goals && <><h3 className="mt-4 font-bold">الأهداف</h3><p className="mt-1 whitespace-pre-line text-sm leading-7 text-muted">{s.goals}</p></>}
            </KSection>
            <div className="space-y-6">
              <KSection title="خطة المجموعة" icon="ListChecks" iconColor="text-k-teal" action={{ href: "?tab=plan", label: "عرض الخطة" }}>
                {activePlan ? (
                  <div><p className="font-bold">{activePlan.plan.title}</p>{activePlan.plan.goal && <p className="mt-1 line-clamp-2 text-sm text-muted">{activePlan.plan.goal}</p>}
                    <div className="mt-3 mb-1 flex justify-between text-sm"><span>التقدم</span><b className="tabular-nums">{activePlan.progress}%</b></div><ProgressBar value={activePlan.progress} color={s.color} label="تقدم الخطة" />
                    <p className="mt-2 text-xs text-muted">{activePlan.done} من {activePlan.total} بنود مكتملة</p></div>
                ) : <KEmpty text={canEditPlan ? "أنشئ خطة المجموعة من تبويب الخطة" : "لم تُنشر خطة بعد"} href={canEditPlan ? "?tab=plan" : undefined} cta="إنشاء خطة" icon="ListChecks" />}
              </KSection>
              {isMember && (
                <div className="flex flex-wrap gap-2">
                  {!myRow?.isPrimary && <ActionForm action={makePrimaryGroup} inlineMsg={false}><input type="hidden" name="specializationId" value={s.id} /><Submit className="btn-outline btn-sm" pendingText="..."><Crown className="size-4" />اجعلها مجموعتي الرئيسية</Submit></ActionForm>}
                  <ActionForm action={leaveSpecialization} inlineMsg={false} confirm="هل تريد الانسحاب من هذه المجموعة؟ لن يتغير مجتمع عضويتك."><input type="hidden" name="specializationId" value={s.id} /><Submit className="btn btn-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" pendingText="...">الانسحاب من المجموعة</Submit></ActionForm>
                </div>
              )}
            </div>
          </div>
          <KSection title="الفعاليات القادمة" icon="CalendarDays" action={{ href: "?tab=calendar", label: "التقويم" }}>
            {upcoming.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{upcoming.slice(0, 3).map(({ e, t }) => <EventCoverCard key={e.id} id={e.id} title={e.title} startAt={e.startAt} cover={e.coverUrl} typeName={t?.name ?? null} typeIcon={t?.icon ?? null} color={t?.color ?? s.color} />)}</div>
              : <KEmpty text="لا توجد فعاليات قادمة للمجموعة" icon="CalendarDays" />}
          </KSection>
          <Feed access={access} scopeType="specialization" scopeId={id} kinds={["announcement"]} title="إعلانات المشرف" composer={false} />
        </div>
      )}

      {tab === "plan" && <PlanBoard plans={plans} canEdit={canEditPlan} meId={user.id} specializationId={id} members={memberOpts} events={eventOpts} />}
      {tab === "calendar" && <MonthCalendar entries={calendar} month={m} baseHref="?tab=calendar" />}
      {tab === "events" && (events.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{events.map(({ e, t }) => <EventCoverCard key={e.id} id={e.id} title={e.title} startAt={e.startAt} cover={e.coverUrl} typeName={t?.name ?? null} typeIcon={t?.icon ?? null} color={t?.color ?? s.color} />)}</div> : <KEmpty text="لا توجد فعاليات لهذه المجموعة بعد" icon="CalendarDays" />)}
      {tab === "projects" && (
        <div className="space-y-4">
          {isMember && <Link href={`/app/projects?new=1&group=${s.id}`} className="btn btn-sm bg-k-orange text-k-navy hover:brightness-105">أضف مشروعاً للمجموعة</Link>}
          {projects.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{projects.map(({ p, owner }) => (
            <article key={p.id} className="k-card p-5"><div className="flex items-start justify-between gap-2"><h3 className="font-bold">{p.title}</h3><Badge tone={p.status === "approved" ? "green" : p.status === "submitted" ? "amber" : "blue"}>{PROJECT_STATUS[p.status]}</Badge></div>
              <p className="mt-2 line-clamp-3 text-sm text-muted">{p.description}</p><p className="mt-3 text-xs text-muted">{owner} · آخر تحديث {fmtDate(p.updatedAt)}</p></article>))}</div>
            : <KEmpty text="لا توجد مشروعات بعد" icon="Rocket" />}
        </div>
      )}
      {tab === "tasks" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <KSection title="تكليفات الفعاليات والتحديات" icon="FileUp" iconColor="text-k-orange">
            {tasks.rows.length ? <ul className="space-y-2">{tasks.rows.map((t) => (
              <li key={t.component_id}><Link href={`/app/events/${t.event_id}#c-${t.component_id}`} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3 hover:bg-k-orange/5">
                <FileUp className="size-5 shrink-0 text-k-orange" /><span className="min-w-0 flex-1"><b className="block truncate text-sm">{t.title}</b><span className="block truncate text-xs text-muted">{t.event_title}{t.end_at ? ` · حتى ${fmtDate(t.end_at)}` : ""}</span></span>
                <Badge tone={t.submitted ? "green" : "amber"}>{t.submitted ? "سُلّم" : "مطلوب"}</Badge></Link></li>))}</ul>
              : <KEmpty text="لا تكليفات حالياً" icon="FileUp" />}
          </KSection>
          <KSection title="بنود الخطة المسندة إليّ" icon="ListChecks" iconColor="text-k-teal">
            {myPlanItems.length ? <ul className="space-y-2">{myPlanItems.map((t) => (
              <li key={t.id}><Link href={`?tab=plan#i-${t.id}`} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3 hover:bg-k-teal/5">
                <ListChecks className="size-5 shrink-0 text-k-teal" /><span className="min-w-0 flex-1"><b className="block truncate text-sm">{t.title}</b><span className="block text-xs text-muted">{t.endDate ? `حتى ${fmtDate(t.endDate)}` : "بلا موعد"} · {t.progress}%</span></span></Link></li>))}</ul>
              : <KEmpty text="لا بنود مسندة إليك" icon="ListChecks" />}
          </KSection>
        </div>
      )}
      {tab === "feed" && <div className="max-w-3xl"><Feed access={access} scopeType="specialization" scopeId={id} /></div>}
      {tab === "library" && <ResourceList items={library} empty="لم تُضف موارد لمكتبة المجموعة بعد" />}
      {tab === "achievements" && (achievements.length ? (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{achievements.map(({ a, name }) => (
          <li key={a.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4"><span className="k-icon size-11 bg-k-violet/10 text-k-violet"><DynIcon name="Award" className="size-5" /></span>
            <span className="min-w-0"><b className="block truncate">{a.title}</b><span className="text-xs text-muted">{name}</span></span></li>))}</ul>
      ) : <KEmpty text="لا توجد إنجازات موثقة لأعضاء المجموعة بعد" icon="Award" />)}
      {tab === "members" && (
        <div className="space-y-6">
          <KSection title="فريق الإشراف" icon="ShieldCheck" iconColor="text-k-teal">
            {staff.length ? <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{staff.map((x) => <li key={x.user_id + x.role} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3"><Avatar name={x.name} src={x.avatar} size={44} /><span><b className="block text-sm">{x.name}</b><span className="text-xs text-muted">{STAFF_ROLE[x.role] ?? x.role}</span></span></li>)}</ul>
              : <p className="text-sm text-muted">لم يُعيَّن فريق إشراف بعد.</p>}
          </KSection>
          <KSection title={`الأعضاء (${members.length})`} icon="UsersRound">
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">{members.map((x) => (
              <li key={x.id} className="flex flex-col items-center gap-2 text-center"><Avatar name={x.name} src={x.avatar} size={52} />
                <span className="text-xs font-medium">{x.name.split(" ").slice(0, 2).join(" ")}</span>{x.id === user.id && <span className="text-[10px] font-bold text-k-teal">أنت</span>}</li>))}</ul>
          </KSection>
          {teams.length > 0 && (
            <KSection title="فرق العمل" icon="UsersRound" iconColor="text-k-violet">
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{teams.map(({ g, leader, n, mine }) => (
                <li key={g.id} className="rounded-2xl border border-line p-4"><div className="flex items-center justify-between gap-2"><b>{g.name}</b>{mine && <Badge tone="green">عضو</Badge>}</div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{g.description}</p><p className="mt-2 text-xs text-muted">القائد: {leader ?? "—"} · {n} عضو</p>
                  {mine && <Link href={`/app/groups/${g.id}`} className="mt-2 inline-block text-sm font-semibold text-k-blue">دخول الفريق ←</Link>}</li>))}</ul>
            </KSection>
          )}
        </div>
      )}
      {tab === "reports" && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="عضو نشط" value={kpis.members} icon="UsersRound" />
            <Stat label="فعالية" value={kpis.events} icon="CalendarDays" color="text-k-orange" />
            <Stat label="نسبة الحضور" value={kpis.attendance == null ? "—" : `${kpis.attendance}%`} icon="UserCheck" color="text-k-teal" />
            <Stat label="مشروعات (المعتمد)" value={`${kpis.projects} (${kpis.projects_done})`} icon="Rocket" color="text-k-violet" />
          </div>
          {plans.map((p) => (
            <KSection key={p.plan.id} title={`مؤشرات «${p.plan.title}»`} icon="Target" iconColor="text-k-teal">
              <ul className="space-y-3">{p.flat.filter((x) => !x.parentId).map((x) => (
                <li key={x.id}><div className="mb-1 flex flex-wrap justify-between gap-2 text-sm"><span><b>{x.title}</b>{x.kpi && <span className="text-muted"> · المؤشر: {x.kpi}</span>}</span><span className="tabular-nums">{x.progress}%</span></div><ProgressBar value={x.progress} color={s.color} label={x.title} /></li>))}</ul>
            </KSection>
          ))}
          {isStaff && <p className="flex items-center gap-2 text-sm text-muted"><Lock className="size-4" />طلبات الانضمام المعلقة: <b>{kpis.pending}</b> · منشورات آخر 30 يوماً: <b>{kpis.posts30}</b> — إدارة الأعضاء والتقارير التفصيلية من <Link className="font-semibold text-k-blue" href={`/admin/specializations/${id}`}>لوحة إدارة المجموعة</Link></p>}
        </div>
      )}
      {!isMember && !isStaff && <p className="mt-6 flex items-center gap-2 text-sm text-muted"><UsersRound className="size-4" />تعرض هذه الصفحة للاطلاع.</p>}
    </div>
  );
}

async function scopeIds(specId: string) {
  return (await db.select({ id: schema.groupScopes.groupId }).from(schema.groupScopes).where(and(eq(schema.groupScopes.scopeType, "specialization"), eq(schema.groupScopes.scopeId, specId)))).map((x) => x.id);
}
