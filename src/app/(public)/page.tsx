import Link from "next/link";
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { ArrowLeft, Atom, Bot, CalendarDays, ClipboardList, CodeXml, Compass, Lightbulb, Rocket, ShieldCheck, Trophy, Users2 } from "lucide-react";
import { db, schema } from "@/server/db";
import { getSettings } from "@/server/services/settings";
import { DynIcon } from "@/components/ui";
import { audienceLabel } from "@/server/services/eligibility";
import { CLUB_KIND } from "@/lib/labels";
import { fmtDate, fmtTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: ClipboardList, t: "قدّم طلبك", d: "بياناتك واهتماماتك وأهدافك في دقائق.", c: "#087EAE" },
  { icon: Compass, t: "اكتشف ميولك", d: "اختبار تفاعلي يقترح المجالات الأنسب لك.", c: "#12B8B0" },
  { icon: ShieldCheck, t: "التوجيه والقبول", d: "يراجع المختصون طلبك ويوجهونك لمجتمعك.", c: "#7950E8" },
  { icon: Users2, t: "انضم لمجالك", d: "تعلّم واعمل مع أقرانك بإشراف متخصص.", c: "#087EAE" },
  { icon: CalendarDays, t: "شارك وتعلّم", d: "ورش ومحاضرات وبرامج وملتقيات وتحديات.", c: "#12B8B0" },
  { icon: Trophy, t: "حقق إنجازاتك", d: "نقاط وشارات وشهادات توثّق رحلتك.", c: "#FFAA24" },
];

export default async function Home() {
  const s = await getSettings();
  const [clubs, specCounts, specs, events, stats] = await Promise.all([
    db.select().from(schema.clubs).where(and(eq(schema.clubs.active, true), eq(schema.clubs.visibility, "public"))).orderBy(asc(schema.clubs.sortOrder)),
    db.select({ clubId: schema.specializations.clubId, c: sql<number>`count(*)::int` }).from(schema.specializations).where(eq(schema.specializations.active, true)).groupBy(schema.specializations.clubId),
    db.select().from(schema.specializations).where(eq(schema.specializations.active, true)).orderBy(asc(schema.specializations.sortOrder)).limit(12),
    db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events)
      .leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId))
      .where(and(eq(schema.events.status, "published"), gte(schema.events.startAt, new Date()),
        sql`exists (select 1 from event_targets t where t.event_id = ${schema.events.id} and t.target_type = 'all')`))
      .orderBy(asc(schema.events.startAt)).limit(3),
    db.execute<{ members: number; clubs: number; specs: number; events: number }>(sql`select
      (select count(distinct user_id)::int from memberships where status='active') members,
      (select count(*)::int from clubs where active and visibility='public') clubs,
      (select count(*)::int from specializations where active) specs,
      (select count(*)::int from events where status in ('published','closed')) events`),
  ]);
  const st = stats.rows[0];
  const numbers = [
    { v: st.members, l: "عضو في المجتمع", c: "#12B8B0" },
    { v: st.clubs, l: "نادٍ ومجتمع", c: "#087EAE" },
    { v: st.specs, l: "مجال تخصصي", c: "#7950E8" },
    { v: st.events, l: "فعالية وبرنامج", c: "#FFAA24" },
  ].filter((n) => n.v > 0);

  return (
    <>
      {/* البطل */}
      <section className="k-landing relative overflow-hidden text-white">
        <div className="dots absolute inset-0 opacity-40" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 md:grid-cols-[1.15fr_1fr] md:pb-28 md:pt-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-medium ring-1 ring-white/20"><span className="size-2 rounded-full bg-k-teal" />{s.org_name}</span>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.25] md:text-[3.4rem]">
              اكتشف موهبتك<br /><span className="bg-gradient-to-l from-k-teal via-[#5EC8F2] to-[#B9A4FF] bg-clip-text text-transparent">وانطلق بها إلى الإبداع</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-white/80">{s.platform_name}: {s.tagline}. رحلة رقمية تبدأ باكتشاف اهتماماتك وتنتهي بإنجازات تفخر بها.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {s.registration_open && <Link href="/join" className="btn bg-k-orange px-6 py-3 text-base font-bold text-k-navy shadow-[0_12px_30px_-10px_rgba(255,170,36,.8)] hover:-translate-y-0.5 hover:brightness-105">ابدأ رحلتك الآن <ArrowLeft className="size-5" /></Link>}
              <Link href="/login" className="btn bg-white/10 px-6 py-3 text-base text-white ring-1 ring-white/25 hover:bg-white/15">لدي حساب</Link>
            </div>
          </div>
          {/* لوحة تعبيرية: المجالات حول نجمة كيان */}
          <div className="relative mx-auto hidden aspect-square w-full max-w-md md:block" aria-hidden>
            <div className="absolute inset-[12%] rounded-full border border-dashed border-white/20" />
            <div className="absolute inset-[28%] rounded-full bg-white/10 ring-1 ring-white/20 backdrop-blur" />
            <svg viewBox="0 0 48 48" className="absolute left-1/2 top-1/2 size-28 -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_8px_30px_rgba(18,184,176,.6)]">
              <defs><linearGradient id="hstar" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#12B8B0" /><stop offset=".45" stopColor="#5EC8F2" /><stop offset=".75" stopColor="#B9A4FF" /><stop offset="1" stopColor="#FFAA24" /></linearGradient></defs>
              <path d="M24 3.5l5.6 12.3 13.4 1.4-10 9.1 2.9 13.2L24 32.8l-11.9 6.7 2.9-13.2-10-9.1 13.4-1.4z" fill="none" stroke="url(#hstar)" strokeWidth="3.6" strokeLinejoin="round" />
              <circle cx="24" cy="23" r="3.6" fill="#FFAA24" />
            </svg>
            {[{ I: CodeXml, p: "left-[6%] top-[18%]", c: "#087EAE" }, { I: Atom, p: "right-[4%] top-[10%]", c: "#12B8B0" }, { I: Lightbulb, p: "right-[0%] bottom-[22%]", c: "#FFAA24" }, { I: Bot, p: "left-[2%] bottom-[16%]", c: "#7950E8" }, { I: Rocket, p: "left-[42%] -bottom-[2%]", c: "#FF7A45" }].map(({ I, p, c }, i) => (
              <span key={i} className={`animate-float absolute grid size-16 place-items-center rounded-2xl text-white shadow-xl ring-1 ring-white/30 ${p}`} style={{ background: c, animationDelay: `${i * 0.5}s` }}><I className="size-8" /></span>
            ))}
          </div>
        </div>
        {/* منحنى سفلي */}
        <svg viewBox="0 0 1440 60" className="absolute inset-x-0 -bottom-px h-10 w-full fill-[var(--bg)] md:h-14" preserveAspectRatio="none" aria-hidden><path d="M0 60V30C240 0 480 0 720 24s480 36 720 6v30z" /></svg>
      </section>

      {/* أرقام فعلية */}
      {numbers.length > 0 && (
        <section className="relative z-10 mx-auto -mt-8 max-w-5xl px-4" aria-label="المنصة بالأرقام">
          <div className="k-card grid grid-cols-2 divide-line p-2 md:grid-cols-4 md:divide-x md:divide-x-reverse">
            {numbers.map((n) => (
              <div key={n.l} className="px-4 py-4 text-center">
                <div className="text-3xl font-extrabold tabular-nums" style={{ color: n.c }}>{n.v.toLocaleString("en")}</div>
                <div className="mt-1 text-sm text-muted">{n.l}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* رحلة العضو */}
      <section id="journey" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20">
        <div className="text-center">
          <span className="text-sm font-bold text-k-teal">كيف تبدأ؟</span>
          <h2 className="mt-2 text-3xl font-extrabold">رحلتك في النادي بست خطوات</h2>
          <p className="mx-auto mt-3 max-w-2xl text-muted">من التسجيل إلى الإنجاز، كل خطوة مصممة لاكتشاف موهبتك وتنميتها.</p>
        </div>
        <ol className="relative mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((x, i) => (
            <li key={x.t} className="k-card k-card-hover relative overflow-hidden p-6">
              <span className="absolute -left-3 -top-5 text-[5.5rem] font-black leading-none opacity-[.07]" style={{ color: x.c }} aria-hidden>{i + 1}</span>
              <span className="k-icon size-12 text-white" style={{ background: x.c }}><x.icon className="size-6" /></span>
              <div className="mt-4 text-xs font-bold" style={{ color: x.c }}>الخطوة {i + 1}</div>
              <h3 className="mt-1 text-lg font-bold">{x.t}</h3>
              <p className="mt-1 text-sm leading-6 text-muted">{x.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* الأندية والمجالات */}
      <section id="clubs" className="scroll-mt-24 bg-surface py-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div><span className="text-sm font-bold text-k-violet">مجتمعات تناسبك</span><h2 className="mt-2 text-3xl font-extrabold">الأندية والمجتمعات</h2></div>
            {s.registration_open && <Link href="/join" className="text-sm font-bold text-k-blue hover:underline">قدّم طلب الانضمام ←</Link>}
          </div>
          {clubs.length === 0 ? <p className="mt-6 text-muted">تُعلن الأندية قريباً.</p> : (
            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {clubs.map((c) => (
                <article key={c.id} className="k-card k-card-hover group relative overflow-hidden p-6">
                  <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: c.color }} />
                  <div className="flex items-start justify-between gap-3">
                    <span className="k-icon size-12 text-white" style={{ background: c.color }}><DynIcon name="Building" className="size-6" /></span>
                    <span className="rounded-full px-3 py-1 text-xs font-bold" style={{ background: `${c.color}1A`, color: c.color }}>{CLUB_KIND[c.kind]}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{c.name}</h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{c.description}</p>
                  <div className="mt-5 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-surface-2 px-3 py-1">{audienceLabel({ gender: c.targetGender, minAge: c.minAge, maxAge: c.maxAge })}</span>
                    <span className="rounded-full bg-surface-2 px-3 py-1">{specCounts.find((x) => x.clubId === c.id)?.c ?? 0} مجالات</span>
                  </div>
                </article>
              ))}
            </div>
          )}
          {specs.length > 0 && (
            <div className="mt-12">
              <h3 className="text-center text-lg font-bold">مجالات تنتظر شغفك</h3>
              <ul className="mt-5 flex flex-wrap justify-center gap-3">
                {specs.map((sp) => (
                  <li key={sp.id} className="flex items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-sm font-semibold" style={{ background: `${sp.color}1A` }}>
                    <span className="grid size-8 place-items-center rounded-full text-white" style={{ background: sp.color }}><DynIcon name={sp.icon ?? undefined} className="size-4" /></span>{sp.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* الفعاليات */}
      <section id="events" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20">
        <div className="text-center"><span className="text-sm font-bold text-k-orange">لا تفوّتها</span><h2 className="mt-2 text-3xl font-extrabold">فعاليات قادمة</h2></div>
        {events.length === 0 ? <p className="mt-6 text-center text-muted">ترقبوا الإعلان عن فعالياتنا القادمة قريباً.</p> : (
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {events.map(({ e, t }) => (
              <article key={e.id} className="k-card k-card-hover flex flex-col overflow-hidden">
                <div className="relative flex h-32 items-center justify-center text-white" style={{ background: `linear-gradient(135deg, ${t?.color ?? "#087EAE"}, #7950E8)` }}>
                  {e.coverUrl ? <img src={e.coverUrl} alt="" className="absolute inset-0 size-full object-cover" /> : <DynIcon name={t?.icon ?? "CalendarDays"} className="size-12 opacity-90" />}
                  {t && <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-bold text-k-navy">{t.name}</span>}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-bold">{e.title}</h3>
                  {e.summary && <p className="mt-1 line-clamp-2 text-sm text-muted">{e.summary}</p>}
                  <div className="mt-auto flex items-center gap-1.5 pt-4 text-xs font-medium text-k-blue"><CalendarDays className="size-4" />{fmtDate(e.startAt, { day: "numeric", month: "long" })} · {fmtTime(e.startAt)}</div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* دعوة للانضمام */}
      {s.registration_open && (
        <section className="mx-auto max-w-6xl px-4 pb-20">
          <div className="k-hero relative overflow-hidden rounded-[2rem] px-6 py-12 text-center text-white md:px-12">
            <div className="dots absolute inset-0 opacity-30" />
            <div className="relative">
              <h2 className="text-3xl font-extrabold">موهبتك تستحق مجتمعاً يرعاها</h2>
              <p className="mx-auto mt-3 max-w-xl text-white/85">انضم إلى {s.platform_name} واكتشف المجال الذي يشبهك.</p>
              <Link href="/join" className="btn mt-7 bg-white px-7 py-3 text-base font-bold text-k-navy hover:-translate-y-0.5">قدّم طلب الانضمام <ArrowLeft className="size-5" /></Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
