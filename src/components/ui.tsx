import Link from "next/link";
import { icons, type LucideProps } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import type { ReactNode } from "react";

/** أيقونة ديناميكية من اسم مخزن في قاعدة البيانات (kebab-case) */
export function DynIcon({ name, ...p }: { name?: string | null } & Omit<LucideProps, "name">) {
  const key = (name ?? "circle").split("-").map((s) => s[0]?.toUpperCase() + s.slice(1)).join("") as keyof typeof icons;
  const I = icons[key] ?? icons.Circle;
  return <I {...p} />;
}

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 animate-fade-up">
      <div>
        {back && <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-brand-600"><icons.ChevronRight className="size-4" />{back.label}</Link>}
        <h1 className="text-2xl font-bold tracking-tight text-ink md:text-[1.7rem]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className, bodyClass, icon }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; icon?: ReactNode }) {
  return (
    <section className={cn("card", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-[0.95rem] font-semibold text-ink">{icon}{title}</h2>
          {actions}
        </header>
      )}
      <div className={cn("p-5", bodyClass)}>{children}</div>
    </section>
  );
}

const TONES = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  blue: "bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100",
  teal: "bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-200",
  green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-200",
  red: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-200",
  violet: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-200",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ children, tone = "slate", color, className }: { children: ReactNode; tone?: Tone; color?: string | null; className?: string }) {
  if (color) return <span className={cn("chip", className)} style={{ background: color + "1f", color }}>{children}</span>;
  return <span className={cn("chip", TONES[tone], className)}>{children}</span>;
}

export const statusTone = (s: string): Tone =>
  ({ active: "green", confirmed: "green", published: "green", verified: "green", present: "green", completed: "green", approved: "green",
    pending: "amber", waitlisted: "violet", waitlist: "violet", draft: "slate", late: "amber", open: "blue", in_progress: "blue", submitted: "teal",
    rejected: "red", cancelled: "red", suspended: "red", absent: "red", ended: "slate", closed: "slate", archived: "slate", excused: "slate", hidden: "red" } as Record<string, Tone>)[s] ?? "slate";

export function Avatar({ name, src, size = 40, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: size * 0.38 };
  if (src) return <img src={src} alt={name} style={style} className={cn("rounded-full object-cover ring-2 ring-surface", className)} />;
  return (
    <span style={style} className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-teal-brand font-bold text-white ring-2 ring-surface", className)}>
      {initials(name)}
    </span>
  );
}

export function Stat({ label, value, icon, tone = "blue", hint }: { label: string; value: ReactNode; icon: keyof typeof icons; tone?: "blue" | "teal" | "amber" | "violet" | "green" | "red" | "navy"; hint?: ReactNode }) {
  const I = icons[icon];
  const tones = { blue: "from-brand-500 to-brand-600", teal: "from-teal-400 to-teal-brand", amber: "from-amber-400 to-accent-600", violet: "from-violet-500 to-indigo-600", green: "from-emerald-400 to-emerald-600", red: "from-rose-400 to-red-600", navy: "from-navy-700 to-navy-900" };
  return (
    <div className="card flex items-center gap-4 p-4 animate-fade-up">
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm", tones[tone])}><I className="size-5" /></span>
      <div className="min-w-0">
        <div className="text-xs text-muted">{label}</div>
        <div className="text-xl font-bold tabular-nums text-ink">{value}</div>
        {hint && <div className="text-[11px] text-muted">{hint}</div>}
      </div>
    </div>
  );
}

export function Empty({ title, hint, icon = "Inbox", action }: { title: string; hint?: string; icon?: keyof typeof icons; action?: ReactNode }) {
  const I = icons[icon];
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-surface-2 text-muted"><I className="size-6" /></span>
      <div className="font-semibold text-ink">{title}</div>
      {hint && <p className="max-w-sm text-sm text-muted">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Tabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number }[]; active: string }) {
  return (
    <nav className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} scroll={false}
          className={cn("flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition",
            t.key === active ? "bg-navy-900 text-white shadow dark:bg-brand-600" : "text-muted hover:bg-surface-2 hover:text-ink")}>
          {t.label}
          {t.count !== undefined && <span className={cn("rounded-full px-1.5 text-[11px]", t.key === active ? "bg-white/20" : "bg-surface-2")}>{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export function Progress({ value, className, color }: { value: number; className?: string; color?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-2", className)}>
      <div className="h-full rounded-full bg-gradient-to-l from-teal-brand to-brand-500 transition-all" style={{ width: `${Math.max(0, Math.min(100, value))}%`, ...(color ? { background: color } : {}) }} />
    </div>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function KV({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="mt-0.5 text-sm font-medium text-ink whitespace-pre-line">{v || "—"}</dd></div>
      ))}
    </dl>
  );
}

export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="card overflow-x-auto">{children}</div>;
}

export function Pager({ page, total, perPage, base }: { page: number; total: number; perPage: number; base: string }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1) return null;
  const href = (p: number) => `${base}${base.includes("?") ? "&" : "?"}page=${p}`;
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted">
      <span>صفحة {page} من {pages} · {total} سجل</span>
      <div className="flex gap-2">
        {page > 1 && <Link className="btn-outline btn-sm" href={href(page - 1)}>السابق</Link>}
        {page < pages && <Link className="btn-outline btn-sm" href={href(page + 1)}>التالي</Link>}
      </div>
    </div>
  );
}
