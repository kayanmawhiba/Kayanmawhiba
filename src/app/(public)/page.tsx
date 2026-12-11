import Link from "next/link";
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { ArrowLeft, ClipboardList, Compass, Users2, CalendarDays, Trophy, ShieldCheck } from "lucide-react";
import { db, schema } from "@/server/db";
import { getSettings } from "@/server/services/settings";
import { DynIcon, Badge } from "@/components/ui";
import { audienceLabel } from "@/server/services/eligibility";
import { CLUB_KIND } from "@/lib/labels";
import { fmtDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function Home() {
  const s = await getSettings();
  const clubs = await db.select().from(schema.clubs).where(and(eq(schema.clubs.active, true), eq(schema.clubs.visibility, "public"))).orderBy(asc(schema.clubs.sortOrder));
  const specCounts = await db.select({ clubId: schema.specializations.clubId, c: sql<number>`count(*)::int` }).from(schema.specializations).where(eq(schema.specializations.active, true)).groupBy(schema.specializations.clubId);
  const specs = await db.select().from(schema.specializations).where(eq(schema.specializations.active, true)).orderBy(asc(schema.specializations.sortOrder)).limit(8);
  const events = await db.select({ e: schema.events, t: schema.eventTypes }).from(schema.events)
    .leftJoin(schema.eventTypes, eq(schema.eventTypes.id, schema.events.typeId))
    .where(and(eq(schema.events.status, "published"), gte(schema.events.startAt, new Date()),
      sql`exists (select 1 from event_targets t where t.event_id = ${schema.events.id} and t.target_type = 'all')`))
    .orderBy(asc(schema.events.startAt)).limit(3);

  const steps = [
    { icon: ClipboardList, t: "قدّم طلب الانضمام", d: "سجّل بياناتك واهتماماتك وأهدافك في دقائق." },
    { icon: Compass, t: "اكتشف ميولك", d: "اختبار تشخيصي تفاعلي يقترح المجالات الأنسب لك." },
    { icon: ShieldCheck, t: "التوجيه والاعتماد", d: "يراجع المختصون طلبك ويوجهونك للمجتمع المناسب." },
    { icon: Users2, t: "انضم لمجالك ومجموعتك", d: "تعلّم واعمل مع أقرانك تحت إشراف متخصص." },
    { icon: CalendarDays, t: "شارك في الفعاليات", d: "محاضرات وورش وبرامج وملتقيات وتحديات." },
    { icon: Trophy, t: "حقق إنجازاتك", d: "نقاط وشارات وشهادات وسجل إنجازات يوثّق رحلتك." },
  ];

  return (
    <>
      <section className="hero-grad relative overflow-hidden text-white">
        <div className="dots absolute inset-0 opacity-60" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-[1.2fr_1fr] md:py-24">
          <div className="animate-fade-up">
            <span className="chip bg-white/10 text-white/90 ring-1 ring-white/15">{s.org_name}</span>
            <h1 className="mt-5 text-4xl font-bold leading-[1.25] md:text-5xl">{s.platform_name}</h1>
            <p className="mt-4 max-w-xl text-lg text-white/80">{s.tagline}. رحلة رقمية متكاملة تبدأ باكتشاف اهتماماتك وتنتهي بإنجازات تفخر بها.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {s.registration_open && <Link href="/join" className="btn-accent px-6 py-3 text-base">ابدأ رحلتك الآن <ArrowLeft className="size-5" /></Link>}
              <Link href="/login" className="btn px-6 py-3 text-base bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/15">لدي حساب</Link>
            </div>
          </div>
          <div className="relative hidden md:block">
            <div className="grid grid-cols-2 gap-3">
              {specs.slice(0, 4).map((sp, i) => (
                <div key={sp.id} className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur animate-fade-up" style={{ animationDelay: `${i * 80}ms` }}>
                  <span className="grid size-10 place-items-center rounded-xl" style={{ background: sp.color }}><DynIcon name={sp.icon ?? undefined} className="size-5" /></span>
                  <div className="mt-3 text-sm font-semibold">{sp.name}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="journey" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-bold">رحلة العضو</h2>
        <p className="mt-1 text-muted">من التسجيل إلى الإنجاز، كل خطوة مصممة لاكتشاف موهبتك وتنميتها.</p>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map((st, i) => (
            <li key={st.t} className="card card-hover flex gap-4 p-5">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-100"><st.icon className="size-5" /></span>
              <div><div className="text-xs font-semibold text-teal-brand">الخطوة {i + 1}</div><div className="font-semibold">{st.t}</div><p className="mt-1 text-sm text-muted">{st.d}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section id="clubs" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-2xl font-bold">الأندية والمجتمعات</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {clubs.map((c) => (
              <article key={c.id} className="card card-hover overflow-hidden">
                <div className="h-2" style={{ background: c.color }} />
                <div className="p-5">
                  <div className="flex items-center justify-between"><Badge color={c.color}>{CLUB_KIND[c.kind]}</Badge><span className="text-xs text-muted">{specCounts.find((x) => x.clubId === c.id)?.c ?? 0} مجالات</span></div>
                  <h3 className="mt-3 text-lg font-bold">{c.name}</h3>
                  <p className="mt-2 line-clamp-3 text-sm text-muted">{c.description}</p>
                  <div className="mt-4 text-xs text-muted">الفئة المستهدفة: {audienceLabel({ gender: c.targetGender, minAge: c.minAge, maxAge: c.maxAge })}</div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="events" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-2xl font-bold">فعاليات قادمة</h2>
        {events.length === 0 ? <p className="mt-4 text-muted">ترقبوا الإعلان عن فعالياتنا القادمة قريباً.</p> : (
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {events.map(({ e, t }) => (
              <div key={e.id} className="card p-5">
                {t && <Badge color={t.color}>{t.name}</Badge>}
                <h3 className="mt-3 font-bold">{e.title}</h3>
                <p className="mt-1 text-sm text-muted line-clamp-2">{e.summary}</p>
                <div className="mt-3 text-xs text-muted">{fmtDateTime(e.startAt)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
