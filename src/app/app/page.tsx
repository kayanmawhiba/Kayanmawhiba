import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { CheckCircle2, Circle, ClipboardCheck, Mail, Megaphone, Sparkles } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Badge, DynIcon } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { respondGroupInvite } from "@/app/actions/member";
import { myGroups, mySpecializations, upcomingEventsFor, pendingTasks, latestAnnouncements, myBadges, latestApplication, latestDiagnostic, journeyProgress, memberCounts, myRank, nextBadges } from "@/server/services/member";
import { totalPoints, levelInfo, leaderboard } from "@/server/services/gamification";
import { getSettings } from "@/server/services/settings";
import { KSection, KEmpty, WelcomeHero, LevelCard, StatTile, EventCoverCard, Podium, BadgeHex, JourneyMountain, type Stage } from "@/components/member/home";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import { REG_STATUS } from "@/lib/labels";

export const metadata = { title: "الرئيسية" };

export default async function MemberHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const [specs, groups, events, tasks, ann, badges, app, diag, journey, points, counts, rank, locked, settings] = await Promise.all([
    mySpecializations(user.id), myGroups(user.id), upcomingEventsFor(user.id, 3), pendingTasks(user.id), latestAnnouncements(user.id, 3),
    myBadges(user.id), latestApplication(user.id), latestDiagnostic(user.id), journeyProgress(user.id), totalPoints(user.id),
    memberCounts(user.id), myRank(user.id), nextBadges(user.id, 3), getSettings(),
  ]);
  const [level, top] = await Promise.all([levelInfo(points), settings.leaderboard_enabled ? leaderboard(3) : Promise.resolve([])]);
  const regs = events.length ? await db.select().from(schema.registrations).where(and(eq(schema.registrations.userId, user.id), inArray(schema.registrations.eventId, events.map((e) => e.e.id)))) : [];
  const invites = groups.filter((g) => g.gm.status === "invited");
  const firstName = user.fullName.split(" ")[0];
  const attended = journey.steps[5]?.done;

  const stages: Stage[] = [
    { key: "discover", label: "اكتشف", done: !!diag, href: "/app/diagnostic", hint: diag ? "أكملت اكتشاف ميولك" : "أكمل الاختبار التشخيصي لاكتشاف ميولك", color: "#12B8B0" },
    { key: "learn", label: "تعلّم", done: !!attended, href: "/app/events", hint: attended ? "حضرت فعاليات النادي" : "احضر أول فعالية", color: "#087EAE" },
    { key: "share", label: "شارك", done: counts.posts > 0, href: "/app/posts", hint: counts.posts ? `نشرت ${counts.posts} مشاركة` : "انشر أول مشاركة في مجتمعك", color: "#7950E8" },
    { key: "create", label: "أبدع", done: counts.projects > 0, href: "/app/posts?tab=projects", hint: counts.projects ? "لديك مشروعات" : "ابدأ مشروعك الأول", color: "#FFAA24" },
  ];
  const message = !diag ? "ابدأ رحلتك باكتشاف ميولك واهتماماتك" : stages.every((s) => s.done) ? "أنت تصنع أثراً، واصل الإبداع!" : "رحلتك لاكتشاف مواهبك مستمرة";

  // تحدياتي الحالية: التكليفات المطلوبة أولاً ثم مراحل الرحلة
  const challenges = [
    ...tasks.map((t) => ({ key: t.component_id, label: `تسليم تكليف: ${t.title}`, done: false, href: `/app/events/${t.event_id}#c-${t.component_id}` })),
    ...journey.steps.map((s) => ({ key: s.label, label: s.label, done: s.done, href: s.href })),
  ];
  const shown = [...challenges.filter((c) => !c.done), ...challenges.filter((c) => c.done)].slice(0, 5);
  const challengePct = Math.round((challenges.filter((c) => c.done).length / Math.max(1, challenges.length)) * 100);
  const recs = (diag?.recommendations ?? []).filter((r) => r.type === "specialization").slice(0, 4);

  return (
    <div className="space-y-6">
      {welcome && <div className="k-card flex items-center gap-3 border-emerald-300 bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"><Sparkles className="size-5" />أهلاً بك في نادي كيان موهبة! تم استلام طلبك، وسنوافيك بالتحديثات عبر الإشعارات.</div>}

      {/* الصف الأول: المستوى + الترحيب */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,23rem)_1fr]">
        <LevelCard points={points} level={level.current?.name ?? null} next={level.next ? { name: level.next.name, minPoints: level.next.minPoints } : null} progress={level.progress} />
        <div className="order-first xl:order-none"><WelcomeHero name={firstName} avatarUrl={user.avatarUrl} message={message} stages={stages} /></div>
      </div>

      {/* تنبيهات تحتاج تصرفاً */}
      {(app && app.s.outcome !== "accept") || invites.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {app && app.s.outcome !== "accept" && (
            <Link href="/app/application" className="k-card k-card-hover flex items-center gap-4 p-4">
              <span className="k-icon size-12 bg-k-blue/10 text-k-blue"><ClipboardCheck className="size-6" /></span>
              <div className="min-w-0 flex-1"><div className="text-sm text-muted">حالة طلب العضوية</div>
                <div className="flex flex-wrap items-center gap-2"><Badge color={app.s.color}>{app.s.name}</Badge><span className="text-xs text-muted">قُدّم في {fmtDate(app.a.createdAt)}</span></div>
                {app.a.decisionReason && <p className="mt-1 line-clamp-1 text-sm">{app.a.decisionReason}</p>}</div>
            </Link>
          )}
          {invites.map(({ g }) => (
            <div key={g.id} className="k-card flex flex-wrap items-center gap-3 border-k-violet/30 p-4">
              <span className="k-icon size-12 bg-k-violet/10 text-k-violet"><Mail className="size-6" /></span>
              <div className="min-w-0 flex-1"><div className="text-sm text-muted">دعوة جديدة</div><div className="font-semibold">الانضمام إلى «{g.name}»</div></div>
              <div className="flex gap-2">
                <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="accept" /><Submit className="btn btn-sm bg-k-violet text-white hover:brightness-110" pendingText="...">قبول</Submit></ActionForm>
                <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="decline" /><Submit className="btn-outline btn-sm" pendingText="...">اعتذار</Submit></ActionForm>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* الإحصاءات */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatTile value={counts.clubs} label="أندية" icon="Flag" color="#FF7A45" href="/app/clubs" />
        <StatTile value={counts.specs} label="مجالات" icon="LayoutGrid" color="#12B8B0" href="/app/specializations" />
        <StatTile value={counts.communities} label="مجتمعات" icon="Users" color="#087EAE" href="/app/clubs" />
        <StatTile value={counts.posts} label="مشاركة" icon="Layers" color="#7950E8" href="/app/posts" />
        <div className="col-span-2 md:col-span-1"><StatTile value={counts.achievements} label="إنجازات" icon="Trophy" color="#FFAA24" href="/app/achievements" /></div>
      </div>

      {/* الصف الثالث */}
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-[1fr_1.55fr_1fr]">
        <KSection title="مجالات التخصص" icon="Compass" action={{ href: "/app/specializations", label: "استكشف" }}>
          {specs.length > 0 ? (
            <ul className="space-y-2.5">
              {specs.map(({ s, m }) => (
                <li key={s.id}>
                  <Link href={`/app/specializations/${s.id}`} className="flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 transition hover:brightness-95" style={{ background: `${s.color}1F` }}>
                    <span className="grid size-8 shrink-0 place-items-center rounded-full text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-4" /></span>
                    <span className="flex-1 truncate text-sm font-bold">{s.name}</span>
                    {m.status !== "active" && <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold text-amber-700">بانتظار الموافقة</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : recs.length > 0 ? (
            <div>
              <p className="mb-3 text-sm text-muted">مقترحة لك حسب ملفك التشخيصي:</p>
              <ul className="space-y-2.5">{recs.map((r) => (
                <li key={r.id}><Link href={`/app/specializations/${r.id}`} className="flex items-center justify-between gap-2 rounded-full border border-dashed border-k-blue/40 px-4 py-2 text-sm font-semibold hover:bg-k-blue/5">
                  <span className="truncate">{r.name}</span><span className="text-xs text-k-blue">{r.score}%</span></Link></li>
              ))}</ul>
            </div>
          ) : <KEmpty text="لم تنضم إلى مجال تخصصي بعد" href="/app/specializations" cta="استكشف المجالات" icon="Shapes" />}
        </KSection>

        <KSection title="الفعاليات القادمة" icon="CalendarDays" action={{ href: "/app/events", label: "عرض الكل" }} className="lg:col-span-2 xl:col-span-1">
          {events.length === 0 ? <KEmpty text="لا توجد فعاليات قادمة موجهة لأنديتك ومجالاتك حالياً" href="/app/events" cta="تصفح الفعاليات" icon="CalendarDays" /> : (
            <div className="grid gap-3 sm:grid-cols-3">
              {events.map(({ e, t }) => {
                const r = regs.find((x) => x.eventId === e.id && x.status !== "cancelled" && x.status !== "rejected");
                return <EventCoverCard key={e.id} id={e.id} title={e.title} startAt={e.startAt} cover={e.coverUrl} typeName={t?.name ?? null} typeIcon={t?.icon ?? null} color={t?.color ?? "#087EAE"} reg={r ? REG_STATUS[r.status] : undefined} />;
              })}
            </div>
          )}
        </KSection>

        <KSection title="تحدياتي الحالية" icon="Target" iconColor="text-k-violet">
          <ul className="divide-y divide-line">
            {shown.map((c) => (
              <li key={c.key}>
                <Link href={c.href} className="flex items-center gap-3 py-2.5 text-sm hover:text-k-blue">
                  {c.done ? <CheckCircle2 className="size-6 shrink-0 fill-emerald-500 text-white" /> : <Circle className="size-6 shrink-0 text-line" strokeWidth={2.2} />}
                  <span className={c.done ? "text-muted" : "font-medium"}>{c.label}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <div className="text-xs text-muted">نسبة الإنجاز</div>
            <div className="mt-1.5 flex items-center gap-3">
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-gradient-to-l from-k-teal to-emerald-500" style={{ width: `${challengePct}%` }} /></div>
              <span className="text-2xl font-extrabold tabular-nums text-k-teal">{challengePct}%</span>
            </div>
          </div>
        </KSection>
      </div>

      {/* الصف الرابع */}
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-[1.55fr_1.15fr_1fr]">
        <KSection title="رحلتي في النادي" icon="ChartNoAxesCombined" className="lg:col-span-2 xl:col-span-1" bodyClass="pt-2">
          <JourneyMountain steps={journey.steps} />
        </KSection>

        <KSection title="آخر الإنجازات" icon="Award" iconColor="text-k-violet" action={{ href: "/app/achievements", label: "الكل" }}>
          {badges.length + locked.length === 0 ? <KEmpty text="شارك في الفعاليات لتحصل على أول شارة" icon="Award" /> : (
            <div className="grid grid-cols-3 gap-3">
              {badges.slice(0, 3).map(({ b }) => <BadgeHex key={b.id} name={b.name} icon={b.icon} color={b.color} hint={b.description} />)}
              {locked.slice(0, Math.max(0, 3 - badges.length)).map((b) => <BadgeHex key={b.id} name={b.name} icon={b.icon} color={b.color} locked hint={`لم تُفتح بعد: ${b.description ?? ""}`} />)}
            </div>
          )}
        </KSection>

        <KSection title="لوحة المتصدرين" icon="Crown" iconColor="text-k-orange" action={settings.leaderboard_enabled ? { href: "/app/achievements?tab=board", label: "عرض اللوحة" } : undefined}>
          {settings.leaderboard_enabled ? (
            <>
              <Podium top={top} meId={user.id} />
              {rank && <p className="mt-4 rounded-xl bg-surface-2 px-3 py-2 text-center text-sm">ترتيبك <b className="text-k-blue">#{rank.rank}</b> من {rank.total} عضو</p>}
            </>
          ) : <KEmpty text="لوحة المتصدرين غير مفعّلة حالياً" icon="Crown" />}
        </KSection>
      </div>

      {/* آخر الإعلانات */}
      {ann.length > 0 && (
        <KSection title="آخر الإعلانات" icon="Megaphone" iconColor="text-k-orange">
          <ul className="grid gap-3 md:grid-cols-3">
            {ann.map(({ p, author }) => (
              <li key={p.id} className="rounded-2xl bg-surface-2 p-4">
                <div className="flex items-start gap-2"><Megaphone className="mt-0.5 size-4 shrink-0 text-k-orange" /><span className="font-semibold">{p.title ?? p.content.slice(0, 60)}</span></div>
                <p className="mt-1.5 line-clamp-3 text-sm text-muted">{p.content}</p>
                <div className="mt-2 text-[11px] text-muted">{author} · {fmtDateTime(p.createdAt)}</div>
              </li>
            ))}
          </ul>
        </KSection>
      )}
    </div>
  );
}
