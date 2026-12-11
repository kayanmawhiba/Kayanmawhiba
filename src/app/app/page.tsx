import Link from "next/link";
import { ClipboardCheck, FileUp, ListChecks, Mail, Megaphone, MessageSquareText, PartyPopper, Sparkles, Telescope } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { eq } from "drizzle-orm";
import { Badge, DynIcon } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { respondGroupInvite } from "@/app/actions/member";
import { myGroups, pendingTasks, latestApplication, journeyProgress, myRank, nextBadges, myBadges } from "@/server/services/member";
import { myCommunities, communityCards, interestProfile, myInterestGroups, upcomingForHome, myProjects, myPlanTasks, achievementSummary, latestUpdates, homeSections } from "@/server/services/structure";
import { totalPoints, levelInfo, leaderboard } from "@/server/services/gamification";
import { getSettings } from "@/server/services/settings";
import { KSection, KEmpty, WelcomeHero, LevelCard, EventCoverCard, Podium, BadgeHex } from "@/components/member/home";
import { ClassChip, CommunityCard, Encourage, GroupCard, InterestChip } from "@/components/member/kayan";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import { REG_STATUS, PROJECT_STATUS } from "@/lib/labels";
import type { HomeSectionKey } from "@/lib/home-sections";

export const metadata = { title: "الرئيسية" };

export default async function MemberHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const [sections, comms, cards, interests, igroups, events, projects, planTasks, ach, updates, teams, tasks, app, journey, points, rank, badges, locked, settings, profile] = await Promise.all([
    homeSections(), myCommunities(user.id), communityCards(), interestProfile(user.id), myInterestGroups(user.id), upcomingForHome(user.id, 3),
    myProjects(user.id), myPlanTasks(user.id), achievementSummary(user.id), latestUpdates(user.id, 4), myGroups(user.id), pendingTasks(user.id),
    latestApplication(user.id), journeyProgress(user.id), totalPoints(user.id), myRank(user.id), myBadges(user.id), nextBadges(user.id, 3), getSettings(),
    db.select({ c: schema.memberProfiles.classification }).from(schema.memberProfiles).where(eq(schema.memberProfiles.userId, user.id)),
  ]);
  const [level, top] = await Promise.all([levelInfo(points), settings.leaderboard_enabled ? leaderboard(3) : Promise.resolve([])]);
  const firstName = user.fullName.split(" ")[0];
  const community = comms.primary?.c ?? null;
  const classification = profile[0]?.c ?? null;
  const groupsEnabled = comms.all.some((x) => x.c.interestGroupsEnabled);
  const invites = teams.filter((g) => g.gm.status === "invited");
  const appPending = app && app.s.outcome !== "accept";
  const todoCount = (appPending ? 1 : 0) + invites.length + tasks.length + planTasks.length;
  const myInterestTiles = [...interests.favorites.map((x) => ({ i: x.i, source: x.mi.source, level: x.mi.level, explore: false })), ...interests.explore.map((x) => ({ i: x.i, source: x.mi.source, level: x.mi.level, explore: true }))];
  const discoveredOnly = interests.discovered.filter((d) => !myInterestTiles.some((t) => t.i.id === d.i.id)).slice(0, 3);
  const activeProjects = projects.filter((p) => p.status !== "approved"), doneProjects = projects.filter((p) => p.status === "approved");

  const render: Record<HomeSectionKey, () => React.ReactNode> = {
    todo: () => todoCount === 0 ? null : (
      <KSection key="todo" title="مطلوب منك الآن" icon="BellRing" iconColor="text-k-orange">
        <ul className="grid gap-3 md:grid-cols-2">
          {appPending && (
            <li><Link href="/app/application" className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 hover:bg-k-blue/5">
              <span className="k-icon size-10 bg-k-blue/10 text-k-blue"><ClipboardCheck className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">طلب العضوية</span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted"><Badge color={app.s.color}>{app.s.name}</Badge>قُدّم في {fmtDate(app.a.createdAt)}</span></span>
            </Link></li>
          )}
          {invites.map(({ g }) => (
            <li key={g.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-k-violet/5 p-3 ring-1 ring-k-violet/20">
              <span className="k-icon size-10 bg-k-violet/10 text-k-violet"><Mail className="size-5" /></span>
              <span className="min-w-0 flex-1 text-sm"><span className="block text-xs text-muted">دعوة للانضمام إلى فريق</span><span className="font-semibold">{g.name}</span></span>
              <span className="flex gap-2">
                <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="accept" /><Submit className="btn btn-sm bg-k-violet text-white hover:brightness-110" pendingText="...">قبول</Submit></ActionForm>
                <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="decline" /><Submit className="btn-outline btn-sm" pendingText="...">اعتذار</Submit></ActionForm>
              </span>
            </li>
          ))}
          {tasks.slice(0, 3).map((t) => (
            <li key={t.component_id}><Link href={`/app/events/${t.event_id}#c-${t.component_id}`} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 hover:bg-k-orange/5">
              <span className="k-icon size-10 bg-k-orange/15 text-[#B86E00]"><FileUp className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">سلّم تكليف «{t.title}»</span><span className="block truncate text-xs text-muted">{t.event_title}</span></span>
            </Link></li>
          ))}
          {planTasks.slice(0, 2).map((t) => (
            <li key={t.id}><Link href={`/app/specializations/${t.group_id}?tab=plan#i-${t.id}`} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 hover:bg-k-teal/5">
              <span className="k-icon size-10 bg-k-teal/10 text-k-teal"><ListChecks className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{t.title}</span><span className="block truncate text-xs text-muted">{t.group_name}{t.end_date ? ` · حتى ${fmtDate(t.end_date)}` : ""}</span></span>
            </Link></li>
          ))}
        </ul>
        {tasks.length + planTasks.length > 5 && <Link href="/app/projects?tab=tasks" className="mt-3 inline-block text-sm font-semibold text-k-blue">كل المهام ({tasks.length + planTasks.length})</Link>}
      </KSection>
    ),

    community: () => cards.length === 0 ? null : (
      <KSection key="community" title={community ? "مجتمعي" : "مجتمعات النادي"} icon="Building" action={{ href: "/app/community", label: community ? "صفحة مجتمعي" : "تعرّف أكثر" }}>
        {!community && <p className="mb-4 rounded-xl bg-k-blue/5 px-4 py-3 text-sm">لم تُحدَّد عضويتك في أحد المجتمعات بعد؛ ستُوجَّه بعد مراجعة طلبك. تعرّف على المجتمعين:</p>}
        <div className="grid gap-4 md:grid-cols-2">
          {[...cards].sort((a, b) => Number(b.id === community?.id) - Number(a.id === community?.id)).map((c) => <CommunityCard key={c.id} c={c} mine={c.id === community?.id} compact={!!community && c.id !== community.id} />)}
        </div>
      </KSection>
    ),

    interests: () => (
      <KSection key="interests" title="مجالات اهتماماتي" icon="Heart" iconColor="text-k-teal" action={{ href: "/app/interests", label: myInterestTiles.length ? "تعديل ميولي" : "حدّد ميولك" }}>
        {myInterestTiles.length === 0 && discoveredOnly.length === 0 ? (
          <Encourage title="ما الذي يشغفك؟" text="اختر المجالات التي تميل إليها أو ترغب في استكشافها، أو أجرِ الاختبار التشخيصي لنكتشفها معاً." href="/app/interests" cta="حدّد ميولك" icon="Heart" />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {myInterestTiles.slice(0, 10).map((t) => <InterestChip key={t.i.id} name={t.i.name} icon={t.i.icon} tone={t.explore ? "violet" : "teal"} tag={t.explore ? "أستكشفه" : t.level ? "★".repeat(t.level) : undefined} />)}
              {discoveredOnly.map((d) => <InterestChip key={d.i.id} name={d.i.name} icon={d.i.icon} tone="muted" tag={`من التشخيص ${d.score}%`} />)}
            </div>
            <p className="mt-3 text-xs text-muted">ميولك جزء من ملفك ولا تعني عضوية؛ نستخدمها لنقترح عليك المجموعات والفعاليات.</p>
          </>
        )}
      </KSection>
    ),

    groups: () => !groupsEnabled ? null : (
      <KSection key="groups" title="مجموعات اهتماماتي" icon="UsersRound" iconColor="text-k-blue" action={igroups.length ? { href: "/app/specializations", label: "كل مجموعاتي" } : undefined}>
        {igroups.length === 0 ? (
          <Encourage title="لم تنضم إلى مجموعة اهتمام بعد" text="مجموعات الاهتمام مساحات تخصصية تلتقي فيها بأقرانك وتنفذ مشروعات وتحديات. نقترح عليك ما يناسب ميولك." href="/app/specializations/explore" cta="استكشف المجموعات" icon="Telescope" />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{igroups.map((g) => <GroupCard key={g.id} g={g} />)}</div>
            <Link href="/app/specializations/explore" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-k-violet hover:underline"><Telescope className="size-4" />استكشف مجموعات أخرى تناسب ميولك</Link>
          </>
        )}
      </KSection>
    ),

    events: () => (
      <KSection key="events" title="الفعاليات القادمة" icon="CalendarDays" action={{ href: "/app/events", label: "كل الفعاليات" }}>
        {events.length === 0 ? <KEmpty text="لا توجد فعاليات قادمة موجهة لك حالياً" href="/app/events" cta="تصفح الفعاليات" icon="CalendarDays" /> : (
          <div className="grid gap-3 sm:grid-cols-3">
            {events.map((e) => (
              <div key={e.id} className="relative">
                <EventCoverCard id={e.id} title={e.title} startAt={e.start_at ? new Date(e.start_at) : null} cover={e.cover_url} typeName={e.type_name} typeIcon={e.type_icon} color={e.type_color ?? "#087EAE"} reg={e.reg_status ? REG_STATUS[e.reg_status] : undefined} />
                <span className="pointer-events-none absolute bottom-2.5 left-3 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-muted">{e.reg_status ? "مسجّل" : e.via_group ? `من ${e.via_group}` : "مقترحة لك"}</span>
              </div>
            ))}
          </div>
        )}
      </KSection>
    ),

    projects: () => (
      <KSection key="projects" title="مشروعاتي" icon="Rocket" iconColor="text-k-orange" action={{ href: "/app/projects", label: "كل المشروعات" }}>
        {projects.length === 0 ? <KEmpty text="لم تبدأ مشروعاً بعد. حوّل فكرتك إلى مشروع وشاركه مع مجموعتك!" href="/app/projects?new=1" cta="ابدأ مشروعاً" icon="Rocket" /> : (
          <>
            <div className="mb-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-k-blue/10 px-2.5 py-1 font-bold text-k-blue">نشطة {activeProjects.length}</span>
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 font-bold text-emerald-700 dark:text-emerald-300">مكتملة {doneProjects.length}</span>
              <span className="rounded-full bg-k-orange/15 px-2.5 py-1 font-bold text-[#9A5B00]">مهام مطلوبة {tasks.length + planTasks.length}</span>
            </div>
            <ul className="divide-y divide-line">
              {projects.slice(0, 3).map((p) => (
                <li key={p.id}><Link href={`/app/projects#p-${p.id}`} className="flex items-center gap-3 py-2.5 hover:text-k-blue">
                  <span className="k-icon size-9 bg-k-orange/10 text-[#B86E00]"><DynIcon name="Rocket" className="size-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.title}</span><span className="block truncate text-xs text-muted">{p.group_name ?? "مشروع شخصي"} · آخر تحديث {fmtDate(p.updated_at)}</span></span>
                  <Badge tone={p.status === "approved" ? "green" : p.status === "submitted" ? "amber" : "blue"}>{PROJECT_STATUS[p.status] ?? p.status}</Badge>
                </Link></li>
              ))}
            </ul>
          </>
        )}
      </KSection>
    ),

    achievements: () => (
      <KSection key="achievements" title="إنجازاتي" icon="Trophy" iconColor="text-k-violet" action={{ href: "/app/achievements", label: "كل الإنجازات" }}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_1fr]">
          {settings.leaderboard_enabled || points > 0 ? <LevelCard points={points} level={level.current?.name ?? null} next={level.next ? { name: level.next.name, minPoints: level.next.minPoints } : null} progress={level.progress} /> : null}
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              {[["الشارات", ach.badges, "text-k-violet"], ["الشهادات", ach.certs, "text-k-teal"], ["الإنجازات الموثقة", ach.achs, "text-k-orange"]].map(([l, v, c]) => (
                <div key={l as string} className="rounded-2xl bg-surface-2 p-3"><div className={`text-2xl font-extrabold tabular-nums ${c}`}>{v}</div><div className="text-xs text-muted">{l}</div></div>
              ))}
            </div>
            {ach.last_title && <p className="flex items-center gap-2 rounded-xl bg-k-violet/5 px-3 py-2 text-sm"><Sparkles className="size-4 text-k-violet" />آخر إنجاز: <b className="truncate">{ach.last_title}</b><span className="mr-auto shrink-0 text-xs text-muted">{fmtDate(ach.last_at!)}</span></p>}
            {badges.length + locked.length > 0 && (
              <div className="grid grid-cols-3 gap-3">
                {badges.slice(0, 3).map(({ b }) => <BadgeHex key={b.id} name={b.name} icon={b.icon} color={b.color} hint={b.description} />)}
                {locked.slice(0, Math.max(0, 3 - badges.length)).map((b) => <BadgeHex key={b.id} name={b.name} icon={b.icon} color={b.color} locked hint={`لم تُفتح بعد: ${b.description ?? ""}`} />)}
              </div>
            )}
          </div>
        </div>
      </KSection>
    ),

    leaderboard: () => !settings.leaderboard_enabled ? null : (
      <KSection key="leaderboard" title="لوحة المتصدرين" icon="Crown" iconColor="text-k-orange" action={{ href: "/app/achievements?tab=board", label: "عرض اللوحة" }}>
        <Podium top={top} meId={user.id} />
        {rank && <p className="mt-4 rounded-xl bg-surface-2 px-3 py-2 text-center text-sm">ترتيبك <b className="text-k-blue">#{rank.rank}</b> من {rank.total} عضو</p>}
      </KSection>
    ),

    updates: () => (
      <KSection key="updates" title="آخر المستجدات" icon="Megaphone" iconColor="text-k-orange">
        {updates.length === 0 ? <KEmpty text="لا توجد مستجدات بعد" icon="Megaphone" /> : (
          <ul className="grid gap-3 md:grid-cols-2">
            {updates.map((p) => (
              <li key={p.id} className="rounded-2xl bg-surface-2 p-4">
                <div className="flex items-start gap-2">
                  {p.kind === "announcement" ? <Megaphone className="mt-0.5 size-4 shrink-0 text-k-orange" /> : <MessageSquareText className="mt-0.5 size-4 shrink-0 text-k-blue" />}
                  <span className="font-semibold">{p.title ?? p.content.slice(0, 70)}</span>
                </div>
                {p.title && <p className="mt-1.5 line-clamp-2 text-sm text-muted">{p.content}</p>}
                <div className="mt-2 flex flex-wrap gap-x-2 text-[11px] text-muted"><span>{p.author}</span>·<span>{p.scope_name ?? "النادي"}</span>·<span>{fmtDateTime(p.created_at)}</span></div>
              </li>
            ))}
          </ul>
        )}
      </KSection>
    ),
  };

  return (
    <div className="space-y-6">
      {welcome && <div className="k-card flex items-center gap-3 border-emerald-300 bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"><PartyPopper className="size-5" />أهلاً بك في نادي كيان موهبة! تم استلام طلبك، وسنوافيك بالتحديثات عبر الإشعارات.</div>}
      <WelcomeHero name={firstName} avatarUrl={user.avatarUrl} steps={journey.steps} percent={journey.percent}
        meta={<><ClassChip classification={classification} onDark />{community && <Link href="/app/community" className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold hover:bg-white/25">{community.name}</Link>}
          <Link href="/app/profile" className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold hover:bg-white/25">ملفي الشخصي</Link></>} />
      {sections.filter((s) => s.enabled).map((s) => render[s.key]?.())}
    </div>
  );
}
