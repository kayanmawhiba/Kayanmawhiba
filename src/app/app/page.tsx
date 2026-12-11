import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { ClipboardCheck, FileUp, Mail, Megaphone, PartyPopper, Sparkles } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Badge, DynIcon } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { respondGroupInvite } from "@/app/actions/member";
import { myGroups, mySpecializations, upcomingEventsFor, pendingTasks, latestAnnouncements, myBadges, latestApplication, latestDiagnostic, journeyProgress, myRank, nextBadges } from "@/server/services/member";
import { totalPoints, levelInfo, leaderboard } from "@/server/services/gamification";
import { getSettings } from "@/server/services/settings";
import { KSection, KEmpty, WelcomeHero, LevelCard, EventCoverCard, Podium, BadgeHex } from "@/components/member/home";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import { REG_STATUS } from "@/lib/labels";

export const metadata = { title: "الرئيسية" };

export default async function MemberHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const [specs, groups, events, tasks, ann, badges, app, diag, journey, points, rank, locked, settings] = await Promise.all([
    mySpecializations(user.id), myGroups(user.id), upcomingEventsFor(user.id, 3), pendingTasks(user.id), latestAnnouncements(user.id, 3),
    myBadges(user.id), latestApplication(user.id), latestDiagnostic(user.id), journeyProgress(user.id), totalPoints(user.id),
    myRank(user.id), nextBadges(user.id, 3), getSettings(),
  ]);
  const [level, top] = await Promise.all([levelInfo(points), settings.leaderboard_enabled ? leaderboard(3) : Promise.resolve([])]);
  const regs = events.length ? await db.select().from(schema.registrations).where(and(eq(schema.registrations.userId, user.id), inArray(schema.registrations.eventId, events.map((e) => e.e.id)))) : [];
  const invites = groups.filter((g) => g.gm.status === "invited");
  const firstName = user.fullName.split(" ")[0];
  const appPending = app && app.s.outcome !== "accept";
  const todoCount = (appPending ? 1 : 0) + invites.length + tasks.length;
  const recs = (diag?.recommendations ?? []).filter((r) => r.type === "specialization").slice(0, 4);

  return (
    <div className="space-y-6">
      {welcome && <div className="k-card flex items-center gap-3 border-emerald-300 bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"><Sparkles className="size-5" />أهلاً بك في نادي كيان موهبة! تم استلام طلبك، وسنوافيك بالتحديثات عبر الإشعارات.</div>}

      {/* الترحيب ورحلة البداية + المستوى */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,22rem)_1fr]">
        <LevelCard points={points} level={level.current?.name ?? null} next={level.next ? { name: level.next.name, minPoints: level.next.minPoints } : null} progress={level.progress} />
        <div className="order-first xl:order-none"><WelcomeHero name={firstName} avatarUrl={user.avatarUrl} steps={journey.steps} percent={journey.percent} /></div>
      </div>

      {/* ما يحتاج تصرفك + الفعاليات القادمة */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <KSection title="مطلوب منك الآن" icon="BellRing" iconColor="text-k-orange">
          {todoCount === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 py-6 text-center">
              <span className="k-icon size-12 bg-emerald-500/10 text-emerald-600"><PartyPopper className="size-6" /></span>
              <p className="font-semibold">لا شيء ينتظرك الآن</p>
              <p className="text-sm text-muted">ستظهر هنا الدعوات والتكليفات وكل ما يحتاج ردك.</p>
            </div>
          ) : (
            <ul className="space-y-3">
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
                  <span className="min-w-0 flex-1 text-sm"><span className="block text-xs text-muted">دعوة للانضمام إلى</span><span className="font-semibold">{g.name}</span></span>
                  <span className="flex gap-2">
                    <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="accept" /><Submit className="btn btn-sm bg-k-violet text-white hover:brightness-110" pendingText="...">قبول</Submit></ActionForm>
                    <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="decline" /><Submit className="btn-outline btn-sm" pendingText="...">اعتذار</Submit></ActionForm>
                  </span>
                </li>
              ))}
              {tasks.slice(0, 4).map((t) => (
                <li key={t.component_id}><Link href={`/app/events/${t.event_id}#c-${t.component_id}`} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 hover:bg-k-orange/5">
                  <span className="k-icon size-10 bg-k-orange/15 text-[#B86E00]"><FileUp className="size-5" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">سلّم تكليف «{t.title}»</span><span className="block truncate text-xs text-muted">{t.event_title}</span></span>
                </Link></li>
              ))}
              {tasks.length > 4 && <li><Link href="/app/posts?tab=tasks" className="text-sm font-semibold text-k-blue">وبقية التكليفات ({tasks.length - 4})</Link></li>}
            </ul>
          )}
        </KSection>

        <KSection title="الفعاليات القادمة" icon="CalendarDays" action={{ href: "/app/events", label: "كل الفعاليات" }}>
          {events.length === 0 ? <KEmpty text="لا توجد فعاليات قادمة موجهة لأنديتك ومجالاتك حالياً" href="/app/events" cta="تصفح الفعاليات" icon="CalendarDays" /> : (
            <div className="grid gap-3 sm:grid-cols-3">
              {events.map(({ e, t }) => {
                const r = regs.find((x) => x.eventId === e.id && x.status !== "cancelled" && x.status !== "rejected");
                return <EventCoverCard key={e.id} id={e.id} title={e.title} startAt={e.startAt} cover={e.coverUrl} typeName={t?.name ?? null} typeIcon={t?.icon ?? null} color={t?.color ?? "#087EAE"} reg={r ? REG_STATUS[r.status] : undefined} />;
              })}
            </div>
          )}
        </KSection>
      </div>

      {/* مجالاتي + الإنجازات + المتصدرون */}
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <KSection title="مجالاتي" icon="Compass" action={{ href: "/app/specializations", label: specs.length ? "إدارة" : "استكشف" }}>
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

        <KSection title="آخر الإنجازات" icon="Award" iconColor="text-k-violet" action={{ href: "/app/achievements", label: "الكل" }}>
          {badges.length + locked.length === 0 ? <KEmpty text="شارك في الفعاليات لتحصل على أول شارة" icon="Award" /> : (
            <div className="grid grid-cols-3 gap-3">
              {badges.slice(0, 3).map(({ b }) => <BadgeHex key={b.id} name={b.name} icon={b.icon} color={b.color} hint={b.description} />)}
              {locked.slice(0, Math.max(0, 3 - badges.length)).map((b) => <BadgeHex key={b.id} name={b.name} icon={b.icon} color={b.color} locked hint={`لم تُفتح بعد: ${b.description ?? ""}`} />)}
            </div>
          )}
        </KSection>

        <KSection title="لوحة المتصدرين" icon="Crown" iconColor="text-k-orange" action={settings.leaderboard_enabled ? { href: "/app/achievements?tab=board", label: "عرض اللوحة" } : undefined} className="lg:col-span-2 xl:col-span-1">
          {settings.leaderboard_enabled ? (
            <>
              <Podium top={top} meId={user.id} />
              {rank && <p className="mt-4 rounded-xl bg-surface-2 px-3 py-2 text-center text-sm">ترتيبك <b className="text-k-blue">#{rank.rank}</b> من {rank.total} عضو</p>}
            </>
          ) : <KEmpty text="لوحة المتصدرين غير مفعّلة حالياً" icon="Crown" />}
        </KSection>
      </div>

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
