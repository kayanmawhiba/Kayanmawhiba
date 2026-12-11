import Link from "next/link";
import { CalendarPlus, CheckCircle2, Megaphone, UserPlus, ChevronLeft, MapPin, Video } from "lucide-react";
import { requireClub } from "./guard";
import { actionCounts, clubOverview } from "@/server/services/club-workspace";
import { Avatar, Badge, Card, DynIcon, Empty, Stat } from "@/components/ui";
import { BarsChart, TrendChart } from "@/components/charts";
import { fmtDate, fmtTime } from "@/lib/utils";
import { TARGET_GENDER, ADMISSION } from "@/lib/labels";

export const metadata = { title: "مساحة النادي" };

export default async function ClubHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, access, club } = await requireClub(id);
  const [counts, d] = await Promise.all([actionCounts(id), clubOverview(id)]);
  const base = `/club/${id}`;
  const k = d.kpi;
  const audience = [TARGET_GENDER[club.targetGender], club.minAge && club.maxAge ? `من ${club.minAge} إلى ${club.maxAge} سنة` : club.minAge ? `من ${club.minAge} سنوات فأكثر` : club.maxAge ? `حتى ${club.maxAge} سنة` : null, ADMISSION[club.admissionMethod]].filter(Boolean).join(" · ");
  const pending = [
    { n: counts.joinReqs, label: "طلبات انضمام للنادي", href: `${base}/requests?tab=join`, icon: "UserPlus", tone: "#1D4ED8" },
    { n: counts.apps, label: "طلبات عضوية موجهة للنادي", href: `${base}/requests?tab=apps`, icon: "ClipboardList", tone: "#7C3AED" },
    { n: counts.specReqs, label: "طلبات انضمام للمجالات", href: `${base}/requests?tab=specs`, icon: "Shapes", tone: "#0E9FB0" },
    { n: counts.regs, label: "تسجيلات فعاليات بانتظار الموافقة", href: `${base}/requests?tab=events`, icon: "CalendarClock", tone: "#D97706" },
    { n: counts.posts, label: "مشاركات بانتظار المراجعة", href: `${base}/community`, icon: "MessageSquareDashed", tone: "#DB2777" },
    { n: counts.reports, label: "بلاغات مفتوحة", href: `${base}/community`, icon: "Flag", tone: "#DC2626" },
  ].filter((x) => x.n > 0);
  const quiet = d.specs.filter((s) => s.active && (s.members === 0 || (s.events30 === 0 && s.posts30 === 0)));

  return (
    <div className="space-y-6">
      {/* ترويسة النادي */}
      <section className="relative overflow-hidden rounded-2xl p-6 text-white md:p-8" style={{ background: `linear-gradient(120deg, ${club.color} 0%, #0B1F3A 85%)` }}>
        <div className="pointer-events-none absolute -left-16 -top-16 size-64 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-white/75">{fmtDate(new Date(), { weekday: "long", day: "numeric", month: "long" })}</p>
            <h1 className="mt-1 text-2xl font-bold md:text-3xl">مرحباً {user.fullName.replace(/^(أ\.|د\.|م\.)\s*/, "").split(" ")[0]}، هذا ملخص {club.name}</h1>
            <p className="mt-2 text-sm text-white/80">{audience}{club.capacity ? ` · الطاقة الاستيعابية ${k.members}/${club.capacity}` : ""}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {access.can("announcements.manage", { clubId: id }) && <Link href={`${base}/community#announce`} className="btn btn-sm bg-white/15 text-white hover:bg-white/25"><Megaphone className="size-4" />إعلان</Link>}
            {access.can("events.manage", { clubId: id }) && <Link href={`/admin/events/new?club=${id}`} className="btn btn-sm bg-white/15 text-white hover:bg-white/25"><CalendarPlus className="size-4" />فعالية</Link>}
            <Link href={`${base}/members#add`} className="btn btn-sm bg-white text-navy-900 hover:bg-white/90"><UserPlus className="size-4" />إضافة عضو</Link>
          </div>
        </div>
      </section>

      {/* بحاجة لقرارك */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">بحاجة لقرارك {counts.total > 0 && <Badge tone="amber">{counts.total}</Badge>}</h2>
        {pending.length === 0 ? (
          <div className="card flex items-center gap-3 p-4 text-sm"><CheckCircle2 className="size-6 text-emerald-600" /><span>لا يوجد ما ينتظر قرارك الآن. أحسنت!</span></div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {pending.map((p) => (
              <Link key={p.label} href={p.href} className="card card-hover flex items-center gap-3 p-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: p.tone }}><DynIcon name={p.icon} className="size-5" /></span>
                <span className="flex-1"><span className="block text-2xl font-bold tabular-nums leading-none">{p.n}</span><span className="text-sm text-muted">{p.label}</span></span>
                <ChevronLeft className="size-5 text-muted" />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* المؤشرات */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="الأعضاء النشطون" value={k.members} icon="Users" tone="navy" hint={k.newMembers ? `+${k.newMembers} خلال 30 يوماً` : "لا جدد خلال 30 يوماً"} />
        <Stat label="المتفاعلون (30 يوماً)" value={k.activeRecently} icon="Activity" tone="green" hint={k.activeRate != null ? `${k.activeRate}% من الأعضاء` : undefined} />
        <Stat label="نسبة الحضور" value={k.attendanceRate != null ? `${k.attendanceRate}%` : "—"} icon="CalendarCheck" tone="teal" hint="في فعاليات النادي" />
        <Stat label="فعاليات قادمة" value={k.upcomingCount} icon="CalendarDays" tone="blue" />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* هذا الأسبوع */}
        <Card title="جلسات هذا الأسبوع" className="lg:col-span-3" actions={<Link href={`${base}/events`} className="text-sm text-brand-600">كل الفعاليات</Link>}>
          {d.week.length === 0 ? <Empty title="لا جلسات خلال هذا الأسبوع" icon="CalendarDays" /> : (
            <ul className="divide-y divide-line">
              {d.week.map((w) => {
                const past = new Date(w.start_at) < new Date();
                return (
                  <li key={w.component_id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="w-16 shrink-0 rounded-lg bg-surface-2 py-1.5 text-center">
                      <div className="text-[11px] text-muted">{fmtDate(w.start_at, { weekday: "short" })}</div>
                      <div className="text-sm font-bold tabular-nums">{fmtTime(w.start_at)}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{w.component}</div>
                      <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
                        {w.component !== w.event_title && <span className="truncate">{w.event_title}</span>}
                        {w.location ? <span className="flex items-center gap-1"><MapPin className="size-3" />{w.location}</span> : w.online_url ? <span className="flex items-center gap-1"><Video className="size-3" />عن بُعد</span> : null}
                        <span>{w.regs} مسجل</span>
                      </div>
                    </div>
                    {past ? (
                      w.marked ? <Badge tone="green">رُصد الحضور ({w.marked})</Badge>
                        : <Link href={`${base}/events/${w.id}/attendance?comp=${w.component_id}`} className="btn-teal btn-sm">رصد الحضور</Link>
                    ) : <Link href={`${base}/events/${w.id}/attendance?comp=${w.component_id}`} className="btn-outline btn-sm">قائمة الحضور</Link>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* صحة المجالات */}
        <Card title="المجالات التخصصية" className="lg:col-span-2" actions={<Link href={`${base}/structure`} className="text-sm text-brand-600">إدارة</Link>}>
          {d.specs.length === 0 ? <Empty title="لا مجالات بعد" icon="Shapes" /> : (
            <ul className="space-y-3">
              {d.specs.map((s) => {
                const isQuiet = quiet.some((q) => q.id === s.id);
                return (
                  <li key={s.id} className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg text-white" style={{ background: s.color ?? "#2563EB" }}><DynIcon name={s.icon} className="size-4" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2"><span className="truncate text-sm font-medium">{s.name}</span>
                        {!s.active ? <Badge tone="slate">موقوف</Badge> : isQuiet ? <Badge tone="amber">يحتاج متابعة</Badge> : <Badge tone="green">نشط</Badge>}</div>
                      <div className="text-xs text-muted">{s.members} عضو · {s.groups} مجموعة · {s.events30} فعالية/30 يوماً{s.pending ? ` · ${s.pending} طلب` : ""}{s.supervisor ? ` · ${s.supervisor}` : " · بلا مشرف"}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="نمو الأعضاء (آخر 6 أشهر)" className="lg:col-span-2"><TrendChart data={d.growth} label="الأعضاء" /></Card>
        <Card title="تركيبة الأعضاء">
          <div className="space-y-4">
            <div><div className="mb-1 text-xs text-muted">الجنس</div><BarsChart data={d.gender} label="أعضاء" horizontal color="#12305A" /></div>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="الفئات العمرية"><BarsChart data={d.ages} label="أعضاء" horizontal color="#0E9FB0" /></Card>
        <Card title="الأكثر تميزاً">
          {d.top.length === 0 ? <Empty title="لا بيانات بعد" icon="Trophy" /> : (
            <ol className="space-y-2.5">
              {d.top.map((t, i) => (
                <li key={t.id} className="flex items-center gap-3">
                  <span className={`grid size-6 place-items-center rounded-full text-xs font-bold ${i === 0 ? "bg-accent text-navy-900" : "bg-surface-2 text-muted"}`}>{i + 1}</span>
                  <Avatar name={t.full_name} src={t.avatar_url} size={32} />
                  <Link href={`${base}/members?q=${encodeURIComponent(t.full_name)}`} className="flex-1 truncate text-sm font-medium hover:text-brand-600">{t.full_name}</Link>
                  <span className="text-sm font-bold tabular-nums">{t.points}<span className="mr-1 text-xs font-normal text-muted">نقطة</span></span>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card title="أعضاء يحتاجون متابعة" actions={<span className="text-xs text-muted">بلا نشاط منذ 30 يوماً</span>}>
          {d.inactive.length === 0 ? <Empty title="جميع الأعضاء متفاعلون" icon="HeartHandshake" /> : (
            <ul className="space-y-2.5">
              {d.inactive.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar name={m.full_name} src={m.avatar_url} size={32} />
                  <span className="flex-1 truncate text-sm">{m.full_name}</span>
                  <span className="text-xs text-muted">منذ {fmtDate(m.joined_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
