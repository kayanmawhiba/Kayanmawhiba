/**
 * مكونات لوحة العضو (نظام تصميم Kayan Club).
 * كل مكون يعرض بيانات فعلية تمرَّر إليه، ويعرض حالة فارغة مناسبة عند غيابها.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { icons, Atom, Bot, CalendarDays, Check, CodeXml, Crown, Lock, Rocket, Shield } from "lucide-react";
import { Avatar, DynIcon } from "../ui";
import { cn, fmtDate } from "@/lib/utils";

/* ───────── بطاقة قسم ───────── */
export function KSection({ title, icon, iconColor = "text-k-blue", action, children, className, bodyClass }: {
  title: string; icon: keyof typeof icons; iconColor?: string; action?: { href: string; label: string }; children: ReactNode; className?: string; bodyClass?: string;
}) {
  const I = icons[icon];
  return (
    <section className={cn("k-card flex flex-col", className)} aria-label={title}>
      <header className="flex items-center justify-between gap-3 px-5 pt-5">
        <h2 className="flex items-center gap-2.5 text-lg font-bold"><I className={cn("size-6", iconColor)} />{title}</h2>
        {action && <Link href={action.href} className="text-sm font-medium text-k-blue hover:underline">{action.label}</Link>}
      </header>
      <div className={cn("flex-1 p-5", bodyClass)}>{children}</div>
    </section>
  );
}

export function KEmpty({ text, href, cta, icon = "Sparkles" }: { text: string; href?: string; cta?: string; icon?: keyof typeof icons }) {
  const I = icons[icon];
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line py-8 text-center">
      <span className="k-icon size-12 bg-k-blue/10 text-k-blue"><I className="size-6" /></span>
      <p className="max-w-60 text-sm text-muted">{text}</p>
      {href && cta && <Link href={href} className="text-sm font-semibold text-k-blue hover:underline">{cta}</Link>}
    </div>
  );
}

/* ───────── البطاقة الترحيبية ───────── */
export type Stage = { key: string; label: string; done: boolean; href: string; hint: string; color: string };

export function WelcomeHero({ name, avatarUrl, message, stages }: { name: string; avatarUrl: string | null; message: string; stages: Stage[] }) {
  return (
    <section className="k-hero relative overflow-hidden rounded-[1.75rem] text-white shadow-[0_20px_40px_-20px_rgba(43,79,216,.7)]" aria-label="ترحيب">
      <div className="dots absolute inset-0 opacity-30" />
      <div className="relative grid min-h-56 items-center gap-6 p-6 md:grid-cols-[1fr_auto] md:p-8">
        <div>
          <h1 className="text-3xl font-extrabold leading-tight md:text-4xl">مرحباً {name} ..</h1>
          <p className="mt-2 text-lg font-medium text-white/90 md:text-xl">{message}</p>
          <ul className="mt-5 flex flex-wrap gap-2.5">
            {stages.map((s) => (
              <li key={s.key}>
                <Link href={s.href} title={s.hint}
                  className={cn("inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold transition hover:scale-[1.03]",
                    s.done ? "text-white shadow-lg" : "bg-white/10 text-white/85 ring-1 ring-white/30 hover:bg-white/20")}
                  style={s.done ? { background: s.color } : undefined}>
                  {s.done ? <Check className="size-3.5" /> : <span className="size-2 rounded-full" style={{ background: s.color }} />}
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {/* رسم تعبيري: العضو محاطاً برموز التقنية والابتكار */}
        <div className="relative hidden h-48 w-80 md:block" aria-hidden>
          <div className="absolute left-1/2 top-1/2 size-44 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/10 ring-1 ring-white/20" />
          <div className="absolute left-1/2 top-1/2 size-60 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/20" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <Avatar name={name} src={avatarUrl} size={120} className="shadow-2xl ring-4 ring-white/40" />
          </div>
          <span className="k-glass k-icon animate-float absolute left-2 top-2 size-14 text-white"><CodeXml className="size-7" /></span>
          <span className="k-glass k-icon animate-float absolute bottom-1 left-6 size-14 text-white" style={{ animationDelay: "1.2s" }}><Atom className="size-7" /></span>
          <span className="k-glass k-icon animate-float absolute -left-6 top-1/2 size-12 -translate-y-1/2 text-white" style={{ animationDelay: ".6s" }}><Bot className="size-6" /></span>
          <span className="animate-float absolute -top-2 right-6 grid size-14 place-items-center rounded-full bg-gradient-to-br from-k-orange to-[#FF7A45] text-white shadow-lg" style={{ animationDelay: "1.8s" }}><Rocket className="size-7" /></span>
        </div>
      </div>
    </section>
  );
}

/* ───────── بطاقة المستوى والنقاط ───────── */
export function LevelCard({ points, level, next, progress }: { points: number; level: string | null; next: { name: string; minPoints: number } | null; progress: number }) {
  return (
    <Link href="/app/achievements?tab=points" className="k-level k-card-hover relative flex flex-col justify-between overflow-hidden rounded-[1.75rem] p-6 text-white shadow-[0_20px_40px_-20px_rgba(20,43,85,.8)]">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="text-4xl font-extrabold tabular-nums">{points}</div>
          <div className="text-sm text-white/75">نقطة</div>
        </div>
        <div className="h-14 w-px bg-white/15" />
        <div className="flex flex-col items-center gap-1.5">
          <span className="relative grid size-12 place-items-center">
            <Shield className="absolute size-12 fill-k-orange text-[#FFD36E]" strokeWidth={1.5} />
            <Crown className="relative size-5 text-white" />
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F7E3B5] px-3 py-1 text-xs font-bold text-[#7A4B00]"><Crown className="size-3.5" />{level ? `المستوى: ${level}` : "بلا مستوى"}</span>
        </div>
      </div>
      <div className="mt-5">
        <p className="text-sm text-white/85">{next ? `باقٍ ${Math.max(0, next.minPoints - points)} نقطة للوصول إلى مستوى «${next.name}»` : "وصلت إلى أعلى مستوى، أحسنت!"}</p>
        <div className="mt-2.5 flex items-center gap-3">
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="التقدم نحو المستوى التالي">
            <div className="h-full rounded-full bg-gradient-to-l from-k-teal to-[#5EEAD4]" style={{ width: `${progress}%` }} />
          </div>
          <span className="text-lg font-bold tabular-nums text-k-teal">{progress}%</span>
        </div>
      </div>
    </Link>
  );
}

/* ───────── بطاقة إحصائية ───────── */
export function StatTile({ value, label, icon, color, href }: { value: number; label: string; icon: keyof typeof icons; color: string; href: string }) {
  const I = icons[icon];
  return (
    <Link href={href} className="k-card k-card-hover flex items-center justify-between gap-3 px-5 py-4">
      <span className="k-icon size-14 rounded-full" style={{ background: `${color}1A`, color }}><I className="size-7" /></span>
      <span className="text-center">
        <span className="block text-3xl font-extrabold tabular-nums leading-none">{value}</span>
        <span className="mt-1 block text-sm text-muted">{label}</span>
      </span>
    </Link>
  );
}

/* ───────── بطاقة فعالية مصورة ───────── */
export function EventCoverCard({ id, title, startAt, cover, typeName, typeIcon, color, reg }: {
  id: string; title: string; startAt: Date | null; cover: string | null; typeName: string | null; typeIcon: string | null; color: string; reg?: string;
}) {
  return (
    <Link href={`/app/events/${id}`} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative h-28 overflow-hidden" style={{ background: `linear-gradient(135deg, ${color} 0%, #2B4FD8 60%, #7950E8 100%)` }}>
        {cover ? <img src={cover} alt="" className="absolute inset-0 size-full object-cover transition group-hover:scale-105" /> : (
          <>
            <div className="dots absolute inset-0 opacity-40" />
            <div className="absolute -bottom-6 -left-4 size-28 rounded-full bg-white/10" />
            <DynIcon name={typeIcon} className="absolute bottom-3 right-1/2 size-14 translate-x-1/2 text-white/90 drop-shadow-lg transition group-hover:scale-110" />
          </>
        )}
        {typeName && <span className="absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-xs font-bold text-white shadow" style={{ background: color }}>{typeName}</span>}
        {reg && <span className="absolute right-2.5 top-2.5 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-k-navy">{reg}</span>}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <h3 className="line-clamp-2 font-bold leading-snug group-hover:text-k-blue">{title}</h3>
        <p className="mt-auto flex items-center gap-1.5 pt-2 text-xs text-muted"><CalendarDays className="size-3.5" />{startAt ? fmtDate(startAt, { day: "2-digit", month: "long", year: "numeric" }) : "يُحدد لاحقاً"}</p>
      </div>
    </Link>
  );
}

/* ───────── لوحة المتصدرين (منصة التتويج) ───────── */
const MEDAL = [
  { ring: "from-[#FFE08A] to-[#F5B301]", text: "text-[#7A4B00]", h: "h-20" },
  { ring: "from-[#E8EEF6] to-[#9FB0C6]", text: "text-[#33435C]", h: "h-14" },
  { ring: "from-[#F7C9A6] to-[#C46A2B]", text: "text-[#5A2A06]", h: "h-10" },
];
export function Podium({ top, meId }: { top: { userId: string; name: string; avatar: string | null; points: number }[]; meId: string }) {
  if (!top.length) return <KEmpty text="لا يوجد متصدرون بعد. شارك لتكون أول من يظهر هنا!" icon="Crown" />;
  const order = [2, 0, 1].filter((i) => top[i]); // الثالث يميناً، الأول وسطاً، الثاني يساراً
  return (
    <ol className="grid grid-cols-3 items-end gap-2">
      {order.map((i) => {
        const p = top[i], m = MEDAL[i];
        return (
          <li key={p.userId} className={cn("flex flex-col items-center text-center", i === 0 && "-mt-3")}>
            {i === 0 && <Crown className="mb-0.5 size-5 fill-k-orange text-k-orange" />}
            <span className={cn("relative grid place-items-center rounded-full bg-gradient-to-b p-1 shadow-md", m.ring)}>
              <Avatar name={p.name} src={p.avatar} size={i === 0 ? 56 : 46} />
              <span className={cn("absolute -bottom-2 grid size-6 place-items-center rounded-full bg-gradient-to-b text-xs font-extrabold ring-2 ring-surface", m.ring, m.text)}>{i + 1}</span>
            </span>
            <span className={cn("mt-3 line-clamp-1 text-sm font-bold", p.userId === meId && "text-k-blue")}>{p.userId === meId ? "أنت" : p.name.split(" ")[0]}</span>
            <span className="text-xs text-muted tabular-nums">{p.points} نقطة</span>
          </li>
        );
      })}
    </ol>
  );
}

/* ───────── الشارات (سداسية) ───────── */
export function BadgeHex({ name, icon, color, locked, hint }: { name: string; icon: string | null; color: string; locked?: boolean; hint?: string | null }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center" title={hint ?? undefined}>
      <span className={cn("k-hex grid size-[4.5rem] place-items-center text-white shadow-lg transition hover:scale-105", locked && "opacity-45 grayscale")}
        style={{ background: `linear-gradient(160deg, ${color}, color-mix(in srgb, ${color} 55%, #142B55))` }}>
        {locked ? <Lock className="size-7" /> : <DynIcon name={icon} className="size-8 drop-shadow" />}
      </span>
      <span className={cn("line-clamp-2 text-xs font-semibold leading-tight", locked && "text-muted")}>{name}</span>
    </div>
  );
}

/* ───────── رحلتي في النادي (جبال وأعلام) ───────── */
export function JourneyMountain({ steps }: { steps: { label: string; done: boolean; href: string }[] }) {
  // نقاط على المسار من القاعدة إلى القمة
  const pts = [[40, 178], [120, 150], [205, 160], [285, 112], [375, 98], [470, 40]];
  const nextIdx = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <div>
      <svg viewBox="0 0 560 210" className="w-full" role="img" aria-label={`رحلتي في النادي: أنجزت ${doneCount} من ${steps.length} مراحل`}>
        <defs>
          <linearGradient id="mback" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#B7A6F5" /><stop offset="1" stopColor="#7950E8" stopOpacity=".55" /></linearGradient>
          <linearGradient id="mfront" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7FB6E8" /><stop offset="1" stopColor="#2B4FD8" stopOpacity=".85" /></linearGradient>
          <linearGradient id="snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        </defs>
        <path d="M0 210 L120 95 L190 135 L300 55 L360 90 L470 20 L560 110 L560 210 Z" fill="url(#mback)" opacity=".7" />
        <path d="M0 210 L90 140 L170 175 L290 95 L380 130 L470 40 L560 150 L560 210 Z" fill="url(#mfront)" />
        <path d="M470 40 L448 62 L460 58 L470 66 L481 57 L494 64 Z" fill="url(#snow)" />
        <path d={`M ${pts.map((p) => p.join(" ")).join(" L ")}`} fill="none" stroke="#fff" strokeWidth="2.5" strokeDasharray="6 7" strokeLinecap="round" opacity=".9" />
        {steps.slice(0, pts.length).map((s, i) => {
          const [x, y] = pts[i];
          const color = s.done ? "#FFAA24" : i === nextIdx ? "#7950E8" : "#ffffff";
          return (
            <a key={s.label} href={s.href} aria-label={`${s.label}: ${s.done ? "مكتملة" : i === nextIdx ? "المرحلة التالية" : "لم تبدأ"}`}>
              <title>{`${s.label}${s.done ? " ✓" : ""}`}</title>
              <circle cx={x} cy={y} r="5" fill="#fff" stroke={color} strokeWidth="2.5" />
              <line x1={x} y1={y - 4} x2={x} y2={y - 30} stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
              <path d={`M ${x} ${y - 30} L ${x + 20} ${y - 24} L ${x} ${y - 17} Z`} fill={color} opacity={s.done || i === nextIdx ? 1 : 0.55}>
                {i === nextIdx && <animate attributeName="opacity" values="1;.45;1" dur="1.8s" repeatCount="indefinite" />}
              </path>
            </a>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted">أنجزت <b className="text-ink">{doneCount}</b> من {steps.length} مراحل</span>
        {nextIdx >= 0 ? <Link href={steps[nextIdx].href} className="font-semibold text-k-violet hover:underline">التالي: {steps[nextIdx].label}</Link> : <span className="font-semibold text-emerald-600">وصلت إلى القمة 🎉</span>}
      </div>
    </div>
  );
}
