import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { ArrowLeft, Info, Lock } from "lucide-react";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Card, KV } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { Feed } from "@/components/feed";
import { requestClubJoin } from "@/app/actions/member";
import { eventIdsForMember } from "@/server/services/events";
import { audienceLabel } from "@/server/services/eligibility";
import { communityCards, myCommunities, exploreGroups, interestProfile, myInterestGroups } from "@/server/services/structure";
import { journeyProgress } from "@/server/services/member";
import { totalPoints } from "@/server/services/gamification";
import { EventCoverCard, KEmpty, KSection } from "@/components/member/home";
import { ClassChip, Encourage, GroupCard, KTabs, ProgressBar, ResourceList, Stat, TIER_META } from "@/components/member/kayan";
import { DynIcon } from "@/components/ui";
import { ADMISSION, PROJECT_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c] = await db.select({ name: schema.clubs.name }).from(schema.clubs).where(eq(schema.clubs.id, id));
  return { title: c?.name ?? "المجتمع" };
}

export default async function CommunityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  const user = await requireUser();
  const access = await getAccess(user.id);
  const [club] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, id));
  if (!club || (!club.active && !access.isPlatform)) notFound();
  if (club.visibility === "hidden" && !access.isPlatform) notFound();

  const [comms, cards, profile] = await Promise.all([
    myCommunities(user.id), communityCards(),
    db.select({ c: schema.memberProfiles.classification }).from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, user.id)),
  ]);
  const myMembership = (await db.select().from(schema.memberships).where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.clubId, id))))[0];
  const isMember = myMembership?.status === "active";
  const staffView = !isMember && (access.isPlatform || access.can("clubs.members", { clubId: id }));
  const full = isMember || staffView;
  const card = cards.find((c) => c.id === id);
  const meta = club.tier ? TIER_META[club.tier] : null;
  const members = card?.members ?? (await db.select({ c: sql<number>`count(*)::int` }).from(schema.memberships).where(and(eq(schema.memberships.clubId, id), eq(schema.memberships.status, "active"))))[0].c;

  // بيانات مشتركة
  const specs = await db.select({ s: schema.specializations, sup: schema.users.fullName, n: sql<number>`(select count(*)::int from specialization_members m where m.specialization_id = ${schema.specializations.id} and m.status = 'active')` })
    .from(schema.specializations).leftJoin(schema.users, eq(schema.users.id, schema.specializations.supervisorUserId))
    .where(and(eq(schema.specializations.clubId, id), eq(schema.specializations.active, true))).orderBy(schema.specializations.sortOrder);
  const specIds = specs.map((x) => x.s.id);
  const evIds = full ? await eventIdsForMember(user.id) : [];
  const targetCond = sql`exists (select 1 from event_targets t where t.event_id = ${schema.events.id} and ((t.target_type = 'club' and t.target_id = ${id})${specIds.length ? sql` or (t.target_type = 'specialization' and t.target_id in (${sql.join(specIds.map((x) => sql`${x}`), sql`, `)}))` : sql``}))`;
  const events = await db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events).leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId))
    .where(and(eq(schema.events.status, "published"), targetCond, sql`coalesce(${schema.events.endAt}, ${schema.events.startAt}) >= now()`,
      staffView || !full ? undefined : evIds.length ? inArray(schema.events.id, evIds) : sql`false`))
    .orderBy(schema.events.startAt).limit(9);
  const library = full ? await db.select().from(schema.libraryItems).where(or(and(eq(schema.libraryItems.scopeType, "club"), eq(schema.libraryItems.scopeId, id)),
    specIds.length ? and(eq(schema.libraryItems.scopeType, "specialization"), inArray(schema.libraryItems.scopeId, specIds)) : sql`false`)).orderBy(desc(schema.libraryItems.createdAt)).limit(12) : [];

  const hero = (
    <section className="relative mb-6 overflow-hidden rounded-[1.75rem] p-6 text-white shadow-[0_20px_40px_-24px_rgba(20,43,85,.8)] md:p-8" style={{ background: meta?.grad ?? `linear-gradient(135deg, ${club.color}, #142B55)` }}>
      <div className="k-geo absolute inset-0 opacity-25" aria-hidden />
      <div className="relative grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="k-glass k-icon size-11"><DynIcon name={meta?.icon ?? "Building"} className="size-6" /></span>
            {isMember ? <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-k-navy">مجتمعك</span> : <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">{staffView ? "عرض إداري" : "صفحة تعريفية"}</span>}
            {isMember && <ClassChip classification={profile[0]?.c ?? null} onDark />}
          </div>
          <h1 className="mt-3 text-3xl font-extrabold md:text-4xl">{club.name}</h1>
          {club.vision && <p className="mt-2 max-w-3xl text-base text-white/90">{club.vision}</p>}
        </div>
        <div className="flex gap-3">
          <div className="k-glass rounded-2xl px-4 py-3 text-center"><div className="text-2xl font-extrabold tabular-nums">{members}</div><div className="text-xs text-white/80">عضو</div></div>
          {club.interestGroupsEnabled && <div className="k-glass rounded-2xl px-4 py-3 text-center"><div className="text-2xl font-extrabold tabular-nums">{specs.length}</div><div className="text-xs text-white/80">مجموعة اهتمام</div></div>}
        </div>
      </div>
    </section>
  );

  /* ───── وضع التعريف: العضو ليس من أعضاء هذا المجتمع ───── */
  if (!full) {
    const mine = comms.primary?.c;
    const canRequest = !club.tier && ["open", "approval"].includes(club.admissionMethod) && myMembership?.status !== "pending";
    return (
      <div>
        {hero}
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <KSection title="عن المجتمع" icon="Info">
            <p className="whitespace-pre-line leading-8">{club.description}</p>
            {club.goals && <><h3 className="mt-4 font-bold">الأهداف</h3><p className="mt-1 whitespace-pre-line text-sm leading-7 text-muted">{club.goals}</p></>}
            {club.interestGroupsEnabled && specs.length > 0 && (
              <div className="mt-5"><h3 className="mb-2 font-bold">مجموعات الاهتمام في هذا المجتمع</h3>
                <div className="flex flex-wrap gap-2">{specs.map(({ s }) => <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold" style={{ background: `${s.color}1A`, color: s.color }}><DynIcon name={s.icon} className="size-4" />{s.name}</span>)}</div></div>
            )}
          </KSection>
          <div className="space-y-6">
            <KSection title="العضوية" icon="ShieldCheck" iconColor="text-k-teal">
              <KV items={[["الفئة المستهدفة", audienceLabel({ gender: club.targetGender, minAge: club.minAge, maxAge: club.maxAge })], ["طريقة القبول", club.tier ? "بقرار من إدارة النادي وفق معايير التصنيف" : ADMISSION[club.admissionMethod]], ["شروط العضوية", club.membershipConditions]]} />
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-k-blue/5 p-3 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-k-blue" />
                {club.tier
                  ? <span>{mine ? <>أنت عضو في <Link className="font-bold text-k-blue" href={`/app/communities/${mine.id}`}>{mine.name}</Link>. </> : null}الانتقال بين مجتمعَي النادي يتم بقرار إداري موثق بعد استيفاء معايير التصنيف والقبول، وليس بطلب مباشر.</span>
                  : myMembership?.status === "pending" ? <span>طلب انضمامك قيد المراجعة.</span> : <span>يمكنك طلب الانضمام إلى هذا المجتمع إذا انطبقت عليك شروطه.</span>}
              </div>
              {canRequest && <ActionForm action={requestClubJoin} className="mt-4"><input type="hidden" name="clubId" value={club.id} /><Submit className="btn-teal w-full">طلب الانضمام</Submit></ActionForm>}
            </KSection>
            {events.length > 0 && <KSection title="من فعالياته" icon="CalendarDays"><ul className="space-y-2 text-sm">{events.slice(0, 3).map(({ e }) => <li key={e.id} className="flex justify-between gap-2"><span className="truncate font-semibold">{e.title}</span><span className="shrink-0 text-muted">{e.startAt ? fmtDate(e.startAt) : ""}</span></li>)}</ul></KSection>}
          </div>
        </div>
      </div>
    );
  }

  /* ───── مجتمع يتيح مجموعات اهتمام (مجتمع كيان موهبة) ───── */
  if (club.interestGroupsEnabled) {
    const [mine, explore, projects, achievements] = await Promise.all([
      myInterestGroups(user.id), exploreGroups(user.id),
      specIds.length ? db.select({ p: schema.projects, owner: schema.users.fullName, g: schema.specializations.name }).from(schema.projects)
        .innerJoin(schema.users, eq(schema.users.id, schema.projects.ownerId)).leftJoin(schema.specializations, eq(schema.specializations.id, schema.projects.specializationId))
        .where(inArray(schema.projects.specializationId, specIds)).orderBy(desc(schema.projects.updatedAt)).limit(6) : Promise.resolve([]),
      db.select({ a: schema.achievements, name: schema.users.fullName }).from(schema.achievements).innerJoin(schema.users, eq(schema.users.id, schema.achievements.userId))
        .innerJoin(schema.memberships, and(eq(schema.memberships.userId, schema.achievements.userId), eq(schema.memberships.clubId, id), eq(schema.memberships.status, "active")))
        .where(eq(schema.achievements.status, "verified")).orderBy(desc(schema.achievements.createdAt)).limit(6),
    ]);
    const myGroupsHere = mine.filter((g) => specIds.includes(g.id));
    return (
      <div>
        {hero}
        <KTabs active={tab} tabs={[
          { key: "overview", label: "نظرة عامة", icon: "LayoutGrid" }, { key: "groups", label: "مجموعات الاهتمام", icon: "Shapes", count: specs.length },
          { key: "events", label: "الفعاليات", icon: "CalendarDays", count: events.length }, { key: "projects", label: "المشروعات", icon: "Rocket", count: projects.length },
          { key: "feed", label: "الإعلانات والمستجدات", icon: "Megaphone" }, { key: "achievements", label: "إنجازات الأعضاء", icon: "Award" }, { key: "library", label: "المكتبة", icon: "LibraryBig", count: library.length },
        ]} />
        {tab === "overview" && (
          <div className="space-y-6">
            <KSection title="مجموعاتي في هذا المجتمع" icon="Shapes" iconColor="text-k-violet" action={{ href: "/app/specializations/explore", label: "استكشف المجموعات" }}>
              {myGroupsHere.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{myGroupsHere.map((g) => <GroupCard key={g.id} g={g} />)}</div>
                : <Encourage title="اختر مجموعتك الأولى" text="انضم إلى مجموعة اهتمام تناسب شغفك لتشارك في خططها وفعالياتها ومشروعاتها." href="/app/specializations/explore" cta="استكشف المجموعات" icon="Telescope" />}
            </KSection>
            <div className="grid gap-6 lg:grid-cols-2">
              <KSection title="الفعاليات القادمة" icon="CalendarDays" action={{ href: "?tab=events", label: "الكل" }}>
                {events.length ? <div className="grid gap-3 sm:grid-cols-2">{events.slice(0, 2).map(({ e, t }) => <EventCoverCard key={e.id} id={e.id} title={e.title} startAt={e.startAt} cover={e.coverUrl} typeName={t?.name ?? null} typeIcon={t?.icon ?? null} color={t?.color ?? "#087EAE"} />)}</div>
                  : <KEmpty text="لا توجد فعاليات قادمة" icon="CalendarDays" />}
              </KSection>
              <KSection title="أحدث المشروعات" icon="Rocket" iconColor="text-k-orange" action={{ href: "?tab=projects", label: "الكل" }}>
                {projects.length ? <ul className="divide-y divide-line">{projects.slice(0, 4).map(({ p, owner, g }) => <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-sm"><span className="min-w-0"><b className="block truncate">{p.title}</b><span className="text-xs text-muted">{owner} · {g}</span></span><Badge tone={p.status === "approved" ? "green" : "blue"}>{PROJECT_STATUS[p.status]}</Badge></li>)}</ul>
                  : <KEmpty text="لم تُعرض مشروعات بعد" icon="Rocket" />}
              </KSection>
            </div>
          </div>
        )}
        {tab === "groups" && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {specs.map(({ s, sup, n }) => {
              const st = mine.find((x) => x.id === s.id)?.status ?? explore.find((x) => x.id === s.id)?.my_status;
              return (
                <Link key={s.id} href={`/app/specializations/${s.id}`} className="group relative flex flex-col overflow-hidden rounded-[1.5rem] border border-line bg-surface p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
                  <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: s.color }} />
                  <div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-6" /></span>
                    <div className="min-w-0"><h3 className="truncate font-bold group-hover:text-k-blue">{s.name}</h3><p className="text-xs text-muted">{sup ?? "بلا مشرف"} · {n} عضو</p></div></div>
                  <p className="mt-3 line-clamp-2 flex-1 text-sm text-muted">{s.description}</p>
                  <span className="mt-3 text-xs font-bold">{st === "active" ? <span className="text-k-teal">أنت عضو</span> : st === "pending" ? <span className="text-amber-600">طلبك قيد المراجعة</span> : <span className="text-k-blue">التفاصيل وطلب الانضمام ←</span>}</span>
                </Link>
              );
            })}
            {specs.length === 0 && <KEmpty text="لم تُنشأ مجموعات اهتمام بعد" icon="Shapes" />}
          </div>
        )}
        {tab === "events" && (events.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{events.map(({ e, t }) => <EventCoverCard key={e.id} id={e.id} title={e.title} startAt={e.startAt} cover={e.coverUrl} typeName={t?.name ?? null} typeIcon={t?.icon ?? null} color={t?.color ?? "#087EAE"} />)}</div> : <KEmpty text="لا توجد فعاليات قادمة" icon="CalendarDays" />)}
        {tab === "projects" && (projects.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{projects.map(({ p, owner, g }) => (
            <article key={p.id} className="k-card p-5"><div className="flex items-start justify-between gap-2"><h3 className="font-bold">{p.title}</h3><Badge tone={p.status === "approved" ? "green" : "blue"}>{PROJECT_STATUS[p.status]}</Badge></div>
              <p className="mt-2 line-clamp-3 text-sm text-muted">{p.description}</p><p className="mt-3 text-xs text-muted">{owner} · {g} · {fmtDate(p.updatedAt)}</p></article>))}</div>
        ) : <KEmpty text="لم تُعرض مشروعات بعد" icon="Rocket" />)}
        {tab === "feed" && <Feed access={access} scopeType="club" scopeId={id} title="إعلانات المجتمع ونقاشاته" />}
        {tab === "achievements" && (achievements.length ? (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{achievements.map(({ a, name }) => (
            <li key={a.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4"><span className="k-icon size-11 bg-k-violet/10 text-k-violet"><DynIcon name="Award" className="size-5" /></span>
              <span className="min-w-0"><b className="block truncate">{a.title}</b><span className="text-xs text-muted">{name}{a.achievedAt ? ` · ${fmtDate(a.achievedAt)}` : ""}</span></span></li>))}</ul>
        ) : <KEmpty text="لا توجد إنجازات موثقة بعد" icon="Award" />)}
        {tab === "library" && <ResourceList items={library} empty="لم تُضف موارد لمكتبة المجتمع بعد" />}
      </div>
    );
  }

  /* ───── مجتمع بلا مجموعات اهتمام (مجتمع الواعدين، أو مجتمع إضافي) ───── */
  const [journey, points, interests, attendance, achs] = await Promise.all([
    journeyProgress(user.id), totalPoints(user.id), interestProfile(user.id),
    db.execute<{ present: number; total: number }>(sql`select count(*) filter (where status in ('present','late'))::int present, count(*)::int total from attendance where user_id = ${user.id}`),
    db.select().from(schema.achievements).where(eq(schema.achievements.userId, user.id)).orderBy(desc(schema.achievements.createdAt)).limit(5),
  ]);
  const programs = events.filter(({ e }) => e.structure !== "single");
  const activities = events.filter(({ e }) => e.structure === "single");
  const att = attendance.rows[0];
  const attPct = att?.total ? Math.round((100 * att.present) / att.total) : null;
  const myInterestIds = new Set([...interests.favorites, ...interests.explore].map((x) => x.i.id));
  const recommended = events.slice(0, 3);
  return (
    <div>
      {hero}
      <KTabs active={tab} tabs={[
        { key: "overview", label: "نظرة عامة", icon: "LayoutGrid" }, { key: "programs", label: "البرامج", icon: "GraduationCap", count: programs.length },
        { key: "activities", label: "الأنشطة والتحديات", icon: "Target", count: activities.length }, { key: "materials", label: "المواد التعليمية", icon: "LibraryBig", count: library.length },
        { key: "progress", label: "سجل تطوري", icon: "TrendingUp" }, { key: "feed", label: "المستجدات", icon: "Megaphone" },
      ]} />
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <KSection title="عن المجتمع" icon="Info"><p className="whitespace-pre-line leading-8">{club.description}</p>{club.goals && <p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted">{club.goals}</p>}</KSection>
            <KSection title="تطوري في المجتمع" icon="TrendingUp" iconColor="text-k-teal" action={{ href: "?tab=progress", label: "السجل الكامل" }}>
              <div className="space-y-4">
                <div><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">رحلة البداية</span><span className="tabular-nums text-muted">{journey.percent}%</span></div><ProgressBar value={journey.percent} label="رحلة البداية" color="#7950E8" /></div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-surface-2 p-3"><div className="text-xl font-extrabold tabular-nums text-k-orange">{points}</div><div className="text-xs text-muted">نقطة</div></div>
                  <div className="rounded-2xl bg-surface-2 p-3"><div className="text-xl font-extrabold tabular-nums text-k-teal">{attPct == null ? "—" : `${attPct}%`}</div><div className="text-xs text-muted">الحضور</div></div>
                  <div className="rounded-2xl bg-surface-2 p-3"><div className="text-xl font-extrabold tabular-nums text-k-violet">{achs.filter((a) => a.status === "verified").length}</div><div className="text-xs text-muted">إنجاز</div></div>
                </div>
              </div>
            </KSection>
          </div>
          <KSection title="مقترحة لك" icon="Sparkles" iconColor="text-k-violet" action={{ href: "/app/interests", label: myInterestIds.size ? "اهتماماتي" : "حدّد اهتماماتك" }}>
            {recommended.length ? <div className="grid gap-3 sm:grid-cols-3">{recommended.map(({ e, t }) => <EventCoverCard key={e.id} id={e.id} title={e.title} startAt={e.startAt} cover={e.coverUrl} typeName={t?.name ?? null} typeIcon={t?.icon ?? null} color={t?.color ?? "#7950E8"} />)}</div>
              : <Encourage title="اكتشف ميولك" text="أجرِ الاختبار التشخيصي وحدّد مجالات اهتمامك لنقترح عليك الأنشطة المناسبة." href="/app/diagnostic" cta="ابدأ الاختبار التشخيصي" icon="Compass" />}
          </KSection>
        </div>
      )}
      {(tab === "programs" || tab === "activities") && ((tab === "programs" ? programs : activities).length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{(tab === "programs" ? programs : activities).map(({ e, t }) => <EventCoverCard key={e.id} id={e.id} title={e.title} startAt={e.startAt} cover={e.coverUrl} typeName={t?.name ?? null} typeIcon={t?.icon ?? null} color={t?.color ?? "#7950E8"} />)}</div>
      ) : <KEmpty text={tab === "programs" ? "لا توجد برامج قادمة حالياً" : "لا توجد أنشطة أو تحديات قادمة حالياً"} href="/app/events" cta="كل الفعاليات" icon="CalendarDays" />)}
      {tab === "materials" && <ResourceList items={library} empty="لم تُضف مواد تعليمية لهذا المجتمع بعد" />}
      {tab === "progress" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <KSection title="رحلتي" icon="Route">
            <ol className="space-y-2">{journey.steps.map((s, i) => (
              <li key={s.label}><Link href={s.href} className="flex items-center gap-3 rounded-xl p-2 hover:bg-surface-2">
                <span className={`grid size-8 place-items-center rounded-full text-xs font-bold ${s.done ? "bg-k-teal text-white" : "bg-surface-2 text-muted"}`}>{s.done ? "✓" : i + 1}</span>
                <span className={s.done ? "font-semibold" : "text-muted"}>{s.label}</span><ArrowLeft className="mr-auto size-4 text-muted" /></Link></li>))}</ol>
          </KSection>
          <KSection title="إنجازاتي" icon="Award" iconColor="text-k-violet" action={{ href: "/app/achievements", label: "إدارة" }}>
            {achs.length ? <ul className="divide-y divide-line">{achs.map((a) => <li key={a.id} className="flex items-center justify-between gap-2 py-2.5 text-sm"><b className="truncate">{a.title}</b><Badge tone={a.status === "verified" ? "green" : "amber"}>{a.status === "verified" ? "موثّق" : "بانتظار التوثيق"}</Badge></li>)}</ul>
              : <KEmpty text="أضف أول إنجاز لك ليظهر في سجل تطورك" href="/app/achievements" cta="إضافة إنجاز" icon="Award" />}
          </KSection>
          {club.tier === "promising" && <Card className="lg:col-span-2"><p className="flex items-start gap-2 p-1 text-sm"><Lock className="mt-0.5 size-4 shrink-0 text-k-violet" />يُرشَّح أعضاء مجتمع الواعدين للانتقال إلى مجتمع كيان موهبة عند استيفاء معايير التصنيف والقبول، ويُتخذ القرار من إدارة النادي ويُوثَّق في سجل عضويتك.</p></Card>}
        </div>
      )}
      {tab === "feed" && <Feed access={access} scopeType="club" scopeId={id} title="مستجدات المجتمع" />}
    </div>
  );
}
