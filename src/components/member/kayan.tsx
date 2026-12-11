/**
 * مكونات الهيكل الجديد: المجتمعات، مجالات الاهتمام، مجموعات الاهتمام، الخطط.
 * نظام بصري موحد: بطاقة بيضاء، شريط لوني رفيع بلون الكيان، أيقونة داخل مربع مستدير.
 */
import type React from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Check, Clock, Crown, Lock, Sparkles, Star, UserRound, UsersRound } from "lucide-react";
import { DynIcon } from "../ui";
import { cn, fmtDate } from "@/lib/utils";

export const TIER_META: Record<string, { label: string; short: string; icon: string; color: string; grad: string }> = {
  gifted: { label: "مجتمع الموهوبين", short: "موهوب", icon: "Gem", color: "#3F7592", grad: "linear-gradient(135deg,#142B55 0%,#3F7592 55%,#0FB5AE 100%)" },
  promising: { label: "مجتمع الواعدين", short: "واعد بالموهبة", icon: "Sprout", color: "#7950E8", grad: "linear-gradient(135deg,#2B1F6B 0%,#7950E8 55%,#FFAA24 120%)" },
};

/** شارة نوع العضوية */
export function ClassChip({ classification, onDark }: { classification: string | null; onDark?: boolean }) {
  const m = classification ? TIER_META[classification] : null;
  if (!m) return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold", onDark ? "bg-white/15 text-white" : "bg-surface-2 text-muted")}>عضو</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold", onDark ? "bg-white text-k-navy" : "text-white")} style={onDark ? undefined : { background: m.color }}>
      <DynIcon name={m.icon} className="size-3.5" style={onDark ? { color: m.color } : undefined} />{m.short}
    </span>
  );
}

/* ───────── بطاقة مجتمع ───────── */
export type CommunityCardData = { id: string; name: string; tier: string | null; color: string; description: string | null; members: number; groups: number; groups_enabled: boolean; next_event: string | null; next_event_id: string | null; next_event_at: string | null };

export function CommunityCard({ c, mine, compact }: { c: CommunityCardData; mine: boolean; compact?: boolean }) {
  const m = c.tier ? TIER_META[c.tier] : null;
  return (
    <article className={cn("group relative flex flex-col overflow-hidden rounded-[1.5rem] border bg-surface transition hover:-translate-y-0.5 hover:shadow-lg", mine ? "border-transparent ring-2 ring-k-teal/60" : "border-line")}>
      <div className="relative overflow-hidden p-5 text-white" style={{ background: m?.grad ?? c.color }}>
        <div className="k-geo absolute inset-0 opacity-30" aria-hidden />
        <div className="relative flex items-start justify-between gap-3">
          <span className="k-glass k-icon size-12"><DynIcon name={m?.icon ?? "Building"} className="size-6" /></span>
          {mine ? <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-k-navy"><Check className="size-3.5 text-k-teal" />مجتمعك</span>
            : <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">للتعرّف والاستكشاف</span>}
        </div>
        <h3 className="relative mt-4 text-xl font-extrabold">{c.name}</h3>
        {!compact && c.description && <p className="relative mt-1 line-clamp-2 text-sm text-white/85">{c.description}</p>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap gap-4 text-sm">
          <span className="flex items-center gap-1.5"><UsersRound className="size-4 text-k-blue" /><b className="tabular-nums">{c.members}</b> عضو</span>
          {c.groups_enabled ? <span className="flex items-center gap-1.5"><DynIcon name="Shapes" className="size-4 text-k-violet" /><b className="tabular-nums">{c.groups}</b> مجموعة اهتمام</span>
            : <span className="flex items-center gap-1.5"><DynIcon name="Sprout" className="size-4 text-k-violet" />برامج تأسيسية وإثرائية</span>}
        </div>
        {c.next_event ? (
          <Link href={`/app/events/${c.next_event_id}`} className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm hover:bg-k-blue/5">
            <CalendarDays className="size-4 shrink-0 text-k-orange" /><span className="min-w-0 flex-1 truncate font-semibold">{c.next_event}</span>
            {c.next_event_at && <span className="shrink-0 text-xs text-muted">{fmtDate(c.next_event_at)}</span>}
          </Link>
        ) : <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">لا توجد فعاليات قادمة حالياً</p>}
        <Link href={`/app/communities/${c.id}`} className={cn("btn btn-sm mt-auto w-full", mine ? "bg-k-navy text-white hover:brightness-110" : "btn-outline")}>
          {mine ? "ادخل مجتمعك" : "تعرّف على المجتمع"}<ArrowLeft className="size-4" />
        </Link>
      </div>
    </article>
  );
}

/* ───────── بطاقة مجال اهتمام ───────── */
/**
 * دليل المفاهيم الثلاثة: يوضّح العلاقة بين مجالات الاهتمام (ميول بلا عضوية)
 * واستكشاف المجموعات (اقتراحات مبنية على الميول) ومجموعات الاهتمام (عضوية فعلية).
 */
export function ConceptGuide({ current, hasGroups = true }: { current: "interests" | "explore" | "groups"; hasGroups?: boolean }) {
  const steps = [
    { key: "interests", href: "/app/interests", icon: "Heart", title: "مجالات اهتماماتي", text: "ما أميل إليه · لا يتطلب انضماماً", color: "#0FB5AE" },
    ...(hasGroups ? [
      { key: "explore", href: "/app/specializations/explore", icon: "Telescope", title: "استكشف المجموعات", text: "مجموعات تقترحها ميولي · اطلب الانضمام", color: "#7950E8" },
      { key: "groups", href: "/app/specializations", icon: "UsersRound", title: "مجموعات اهتماماتي", text: "المجموعات التي انضممت إليها فعلاً", color: "#087EAE" },
    ] : []),
  ] as const;
  return (
    <nav aria-label="مجالاتي ومجموعاتي" className="grid gap-2 sm:grid-cols-3">
      {steps.map((st, i) => {
        const on = st.key === current;
        return (
          <Link key={st.key} href={st.href} aria-current={on ? "page" : undefined}
            className={cn("relative flex items-center gap-3 rounded-2xl border p-3 transition", on ? "border-transparent bg-surface shadow-md ring-2" : "border-line bg-surface/60 hover:bg-surface")}
            style={on ? ({ "--tw-ring-color": st.color } as React.CSSProperties) : undefined}>
            <span className="grid size-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: st.color }}><DynIcon name={st.icon} className="size-4" /></span>
            <span className="min-w-0"><b className="block text-sm">{i + 1}. {st.title}</b><span className="block truncate text-xs text-muted">{st.text}</span></span>
            {i < steps.length - 1 && <ArrowLeft className="absolute -left-3 top-1/2 z-10 hidden size-5 -translate-y-1/2 rounded-full bg-bg p-0.5 text-muted sm:block" aria-hidden />}
          </Link>
        );
      })}
    </nav>
  );
}

/** مجال اهتمام بشكل «وسم» مضغوط — يختلف بصرياً عن بطاقة المجموعة حتى لا يُظن عضوية */
export function InterestChip({ name, icon, tag, tone = "teal" }: { name: string; icon: string | null; tag?: string; tone?: "teal" | "violet" | "muted" }) {
  const t = tone === "teal" ? "border-k-teal/30 bg-k-teal/5 text-k-teal" : tone === "violet" ? "border-k-violet/30 bg-k-violet/5 text-k-violet" : "border-line bg-surface-2 text-muted";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm", t)}>
      <DynIcon name={icon ?? "Sparkles"} className="size-4 shrink-0" />
      <b className="font-semibold text-ink">{name}</b>
      {tag && <span className="text-[11px] opacity-80">· {tag}</span>}
    </span>
  );
}

const SOURCE: Record<string, string> = { self: "أضفته بنفسك", diagnostic: "من التشخيص", application: "من طلب الانضمام" };
export function InterestTile({ name, icon, category, source, explore, score, level, href }: { name: string; icon: string | null; category?: string | null; source?: string; explore?: boolean; score?: number; level?: number | null; href?: string }) {
  const body = (
    <>
      <span className={cn("k-icon size-11 shrink-0", explore ? "bg-k-violet/10 text-k-violet" : "bg-k-teal/10 text-k-teal")}><DynIcon name={icon ?? "Sparkles"} className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{name}</span>
        <span className="block truncate text-xs text-muted">
          {explore ? "أرغب في استكشافه" : score != null ? `اكتُشف من التشخيص · ${score}%` : source ? SOURCE[source] ?? category : category}
        </span>
        {level ? <span className="mt-1 flex gap-0.5" aria-label={`مستوى الاهتمام ${level} من 5`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cn("size-3", i <= level ? "fill-k-orange text-k-orange" : "text-line")} />)}</span> : null}
      </span>
    </>
  );
  const cls = "flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 transition";
  return href ? <Link href={href} className={cn(cls, "hover:-translate-y-0.5 hover:border-k-teal/50 hover:shadow-md")}>{body}</Link> : <div className={cls}>{body}</div>;
}

/* ───────── بطاقة مجموعة اهتمام ───────── */
export type GroupCardData = { id: string; name: string; color: string; icon: string | null; status: string; is_primary: boolean; supervisor: string | null; members: number;
  next_event: string | null; next_event_at: string | null; last_update: string | null; plan_progress: number | null };

export function GroupCard({ g }: { g: GroupCardData }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[1.5rem] border border-line bg-surface transition hover:-translate-y-0.5 hover:shadow-lg">
      <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: g.color }} aria-hidden />
      <div className="flex items-start gap-3 p-5 pb-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl text-white shadow-md" style={{ background: `linear-gradient(150deg, ${g.color}, color-mix(in srgb, ${g.color} 60%, #142B55))` }}><DynIcon name={g.icon} className="size-7" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-bold">{g.name}</h3>
          <p className="flex items-center gap-1 truncate text-xs text-muted"><UserRound className="size-3.5" />{g.supervisor ?? "بلا مشرف بعد"}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {g.is_primary && <span className="inline-flex items-center gap-1 rounded-full bg-k-orange/15 px-2 py-0.5 text-[11px] font-bold text-[#9A5B00]"><Crown className="size-3" />مجموعتي الرئيسية</span>}
            {g.status === "pending" && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">بانتظار الموافقة</span>}
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold"><UsersRound className="size-3" />{g.members} عضو</span>
          </div>
        </div>
      </div>
      <dl className="space-y-2 px-5 text-sm">
        <div className="flex items-center gap-2"><dt className="sr-only">الفعالية القادمة</dt><CalendarDays className="size-4 shrink-0 text-k-orange" />
          <dd className="min-w-0 flex-1 truncate">{g.next_event ? <><b>{g.next_event}</b>{g.next_event_at && <span className="text-muted"> · {fmtDate(g.next_event_at)}</span>}</> : <span className="text-muted">لا فعالية قادمة</span>}</dd></div>
        <div className="flex items-center gap-2 text-muted"><dt className="sr-only">آخر تحديث</dt><Clock className="size-4 shrink-0" /><dd>{g.last_update ? `آخر تحديث ${fmtDate(g.last_update)}` : "لا تحديثات بعد"}</dd></div>
      </dl>
      {g.plan_progress != null && (
        <div className="px-5 pt-3">
          <div className="mb-1 flex justify-between text-xs"><span className="font-semibold">تقدم خطة المجموعة</span><span className="tabular-nums text-muted">{g.plan_progress}%</span></div>
          <ProgressBar value={g.plan_progress} color={g.color} label="تقدم خطة المجموعة" />
        </div>
      )}
      <div className="mt-auto p-5 pt-4">
        {g.status === "pending" ? <span className="btn btn-sm w-full cursor-default bg-surface-2 text-muted"><Lock className="size-4" />بانتظار قبول المشرف</span>
          : <Link href={`/app/specializations/${g.id}`} className="btn btn-sm w-full text-white hover:brightness-110" style={{ background: g.color }}>ادخل المجموعة<ArrowLeft className="size-4" /></Link>}
      </div>
    </article>
  );
}

export function ProgressBar({ value, color = "#0FB5AE", label, className }: { value: number; color?: string; label: string; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-surface-2", className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${v}%`, background: color }} />
    </div>
  );
}

/** حالة فارغة مشجعة بزر */
export function Encourage({ title, text, href, cta, icon = "Sparkles" }: { title: string; text: string; href: string; cta: string; icon?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[1.5rem] border border-dashed border-k-teal/40 bg-k-teal/[.04] px-6 py-8 text-center">
      <span className="k-icon size-14 bg-k-teal/10 text-k-teal"><DynIcon name={icon} className="size-7" /></span>
      <div><p className="font-bold">{title}</p><p className="mt-1 max-w-md text-sm text-muted">{text}</p></div>
      <Link href={href} className="btn btn-sm bg-k-teal text-white hover:brightness-110"><Sparkles className="size-4" />{cta}</Link>
    </div>
  );
}

/* ───────── قائمة موارد المكتبة ───────── */
const RES_ICON: Record<string, string> = { file: "FileText", video: "PlayCircle", article: "Newspaper", link: "Link2" };
const RES_TYPE: Record<string, string> = { file: "ملف", video: "فيديو", article: "مقال", link: "رابط" };
export function ResourceList({ items, empty = "لا توجد موارد بعد" }: { items: { id: string; title: string; description: string | null; type: string; url: string }[]; empty?: string }) {
  if (!items.length) return <p className="rounded-2xl border border-dashed border-line py-8 text-center text-sm text-muted">{empty}</p>;
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {items.map((i) => (
        <a key={i.id} href={i.url} target="_blank" rel="noopener noreferrer" className="flex gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:-translate-y-0.5 hover:shadow-md">
          <span className="k-icon size-10 shrink-0 bg-k-steel/10 text-k-steel"><DynIcon name={RES_ICON[i.type] ?? "Link2"} className="size-5" /></span>
          <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{i.title}</span>
            {i.description && <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{i.description}</span>}
            <span className="mt-1.5 inline-block rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold">{RES_TYPE[i.type] ?? i.type}</span></span>
        </a>
      ))}
    </div>
  );
}

/** شريط تبويبات بأسلوب الهوية (روابط ?tab=) */
export function KTabs({ active, tabs }: { active: string; tabs: { key: string; label: string; icon?: string; count?: number }[] }) {
  return (
    <nav className="-mx-1 mb-6 flex gap-1.5 overflow-x-auto px-1 pb-1" aria-label="أقسام الصفحة">
      {tabs.map((t) => (
        <Link key={t.key} href={`?tab=${t.key}`} scroll={false} aria-current={active === t.key ? "page" : undefined}
          className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition",
            active === t.key ? "bg-k-navy text-white shadow-md" : "bg-surface text-muted ring-1 ring-line hover:text-fg hover:ring-k-teal/50")}>
          {t.icon && <DynIcon name={t.icon} className="size-4" />}{t.label}
          {t.count != null && <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", active === t.key ? "bg-white/20" : "bg-surface-2")}>{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** رقم إحصائي صغير */
export function Stat({ label, value, icon, color = "text-k-blue" }: { label: string; value: number | string; icon: string; color?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
      <span className={cn("k-icon size-11 bg-surface-2", color)}><DynIcon name={icon} className="size-5" /></span>
      <span><span className="block text-2xl font-extrabold tabular-nums leading-none">{value}</span><span className="text-xs text-muted">{label}</span></span>
    </div>
  );
}
