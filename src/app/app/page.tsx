import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { CheckCircle2, Circle, ArrowLeft, Sparkles, Megaphone, ClipboardCheck, Mail } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, DynIcon, Empty, Progress, Stat } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { EventCard } from "@/components/event-card";
import { respondGroupInvite } from "@/app/actions/member";
import { myClubs, mySpecializations, myGroups, upcomingEventsFor, pendingTasks, latestAnnouncements, myBadges, latestApplication, journeyProgress } from "@/server/services/member";
import { totalPoints, levelInfo } from "@/server/services/gamification";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export const metadata = { title: "الرئيسية" };

export default async function MemberHome({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const [clubs, specs, groups, events, tasks, ann, badges, app, journey, points] = await Promise.all([
    myClubs(user.id), mySpecializations(user.id), myGroups(user.id), upcomingEventsFor(user.id, 6), pendingTasks(user.id),
    latestAnnouncements(user.id), myBadges(user.id), latestApplication(user.id), journeyProgress(user.id), totalPoints(user.id),
  ]);
  const level = await levelInfo(points);
  const regs = events.length ? await db.select().from(schema.registrations).where(and(eq(schema.registrations.userId, user.id), inArray(schema.registrations.eventId, events.map((e) => e.e.id)))) : [];
  const invites = groups.filter((g) => g.gm.status === "invited");
  const activeClubs = clubs.filter((c) => c.m.status === "active");
  const hour = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false, timeZone: "Asia/Riyadh" }).format(new Date()));

  return (
    <div className="space-y-6">
      {welcome && <div className="card flex items-center gap-3 border-emerald-300 bg-emerald-50 p-4 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200"><Sparkles className="size-5" />أهلاً بك في نادي كيان موهبة! تم استلام طلبك، وسنوافيك بالتحديثات عبر الإشعارات.</div>}

      <section className="hero-grad relative overflow-hidden rounded-3xl p-6 text-white md:p-8 animate-fade-up">
        <div className="dots absolute inset-0 opacity-50" />
        <div className="relative flex flex-wrap items-center gap-5">
          <Avatar name={user.fullName} src={user.avatarUrl} size={72} className="ring-4 ring-white/20" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-white/70">{hour < 12 ? "صباح الخير" : "مساء الخير"} 👋</p>
            <h1 className="text-2xl font-bold md:text-3xl">{user.fullName}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              {activeClubs.map(({ c }) => <span key={c.id} className="chip bg-white/15 text-white ring-1 ring-white/20">{c.name}</span>)}
              {level.current && <span className="chip bg-accent text-navy-900">المستوى: {level.current.name}</span>}
            </div>
          </div>
          <div className="w-full rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur sm:w-72">
            <div className="flex items-baseline justify-between"><span className="text-sm text-white/75">نقاطي</span><span className="text-2xl font-bold tabular-nums">{points}</span></div>
            <Progress value={level.progress} className="mt-2 bg-white/15" />
            <div className="mt-1.5 text-xs text-white/70">{level.next ? `${level.next.minPoints - points} نقطة للوصول إلى «${level.next.name}»` : "وصلت إلى أعلى مستوى 🎉"}</div>
          </div>
        </div>
      </section>

      {app && app.s.outcome !== "accept" && (
        <Card title="حالة طلب العضوية" icon={<ClipboardCheck className="size-4 text-brand-600" />} actions={<Link href="/app/application" className="text-sm text-brand-600">التفاصيل</Link>}>
          <div className="flex flex-wrap items-center gap-3"><Badge color={app.s.color}>{app.s.name}</Badge><span className="text-sm text-muted">قُدّم في {fmtDate(app.a.createdAt)}</span>
            {app.a.decisionReason && <span className="text-sm">— {app.a.decisionReason}</span>}</div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="أنديتي ومجتمعاتي" value={activeClubs.length} icon="Building" tone="navy" />
        <Stat label="مجالاتي التخصصية" value={specs.filter((s) => s.m.status === "active").length} icon="Shapes" tone="teal" />
        <Stat label="مجموعاتي" value={groups.filter((g) => g.gm.status === "active").length} icon="UsersRound" tone="violet" />
        <Stat label="الشارات" value={badges.length} icon="Award" tone="amber" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title="الفعاليات القادمة" actions={<Link href="/app/events" className="text-sm text-brand-600">عرض الكل</Link>}>
            {events.length === 0 ? <Empty title="لا توجد فعاليات قادمة حالياً" hint="ستظهر هنا الفعاليات الموجهة لأنديتك ومجالاتك" icon="CalendarDays" /> : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {events.map(({ e, t }) => <EventCard key={e.id} e={e} t={t} href={`/app/events/${e.id}`} regStatus={regs.find((r) => r.eventId === e.id && r.status !== "cancelled")?.status} />)}
              </div>
            )}
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card title="المهام المطلوبة" icon={<ClipboardCheck className="size-4 text-teal-brand" />}>
              {tasks.length === 0 ? <p className="text-sm text-muted">لا توجد مهام مطلوبة الآن ✨</p> : (
                <ul className="space-y-2">{tasks.map((t) => (
                  <li key={t.component_id}><Link href={`/app/events/${t.event_id}#c-${t.component_id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line p-3 hover:bg-surface-2">
                    <div><div className="text-sm font-medium">{t.title}</div><div className="text-xs text-muted">{t.event_title}</div></div><ArrowLeft className="size-4 text-muted" /></Link></li>
                ))}</ul>
              )}
            </Card>
            <Card title="الدعوات الجديدة" icon={<Mail className="size-4 text-violet-600" />}>
              {invites.length === 0 ? <p className="text-sm text-muted">لا توجد دعوات جديدة</p> : (
                <ul className="space-y-2">{invites.map(({ g }) => (
                  <li key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-line p-3">
                    <div className="text-sm font-medium">دعوة للانضمام إلى «{g.name}»</div>
                    <div className="flex gap-1">
                      <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="accept" /><Submit className="btn-teal btn-sm" pendingText="...">قبول</Submit></ActionForm>
                      <ActionForm action={respondGroupInvite} inlineMsg={false}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="decline" /><Submit className="btn-outline btn-sm" pendingText="...">اعتذار</Submit></ActionForm>
                    </div>
                  </li>))}</ul>
              )}
            </Card>
          </div>

          <Card title="آخر الإعلانات" icon={<Megaphone className="size-4 text-accent" />}>
            {ann.length === 0 ? <p className="text-sm text-muted">لا توجد إعلانات</p> : (
              <ul className="divide-y divide-line">{ann.map(({ p, author }) => (
                <li key={p.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2"><span className="font-medium">{p.title ?? p.content.slice(0, 60)}</span><span className="text-xs text-muted">{fmtDateTime(p.createdAt)}</span></div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{p.content}</p><span className="text-xs text-muted">— {author}</span>
                </li>))}</ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="مؤشر التقدم الشخصي">
            <div className="mb-3 flex items-baseline justify-between"><span className="text-3xl font-bold text-brand-600 tabular-nums">{journey.percent}%</span><span className="text-xs text-muted">من رحلتك</span></div>
            <Progress value={journey.percent} />
            <ul className="mt-4 space-y-2">{journey.steps.map((s) => (
              <li key={s.label}><Link href={s.href} className="flex items-center gap-2 text-sm hover:text-brand-600">
                {s.done ? <CheckCircle2 className="size-4 text-emerald-500" /> : <Circle className="size-4 text-muted" />}<span className={s.done ? "text-muted line-through" : ""}>{s.label}</span></Link></li>))}</ul>
          </Card>

          <Card title="مجالاتي التخصصية" actions={<Link href="/app/specializations" className="text-sm text-brand-600">استكشف</Link>}>
            {specs.length === 0 ? <p className="text-sm text-muted">لم تنضم لمجال بعد</p> : (
              <ul className="space-y-2">{specs.map(({ s, m }) => (
                <li key={s.id}><Link href={`/app/specializations/${s.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-surface-2">
                  <span className="grid size-9 place-items-center rounded-lg text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-4" /></span>
                  <span className="flex-1 text-sm font-medium">{s.name}</span>{m.status !== "active" && <Badge tone="amber">بانتظار الموافقة</Badge>}</Link></li>))}</ul>
            )}
          </Card>

          <Card title="الإنجازات والشارات" actions={<Link href="/app/achievements" className="text-sm text-brand-600">الكل</Link>}>
            {badges.length === 0 ? <p className="text-sm text-muted">شارك في الفعاليات لتحصل على أول شارة!</p> : (
              <div className="grid grid-cols-3 gap-3">{badges.slice(0, 6).map(({ b }) => (
                <div key={b.id} className="flex flex-col items-center gap-1 text-center" title={b.description ?? ""}>
                  <span className="grid size-12 place-items-center rounded-full text-white shadow" style={{ background: b.color }}><DynIcon name={b.icon} className="size-5" /></span>
                  <span className="text-[11px] font-medium leading-tight">{b.name}</span></div>))}</div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
