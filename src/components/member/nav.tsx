"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { icons, PanelRightClose, PanelRightOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { KayanLogo } from "../brand";
import { SIDEBAR_COOKIE } from "@/lib/ui-prefs";

export type MemberNavItem = {
  href: string; label: string; icon: keyof typeof icons; exact?: boolean;
  /** عدد أشياء تنتظر تصرف العضو (دعوات، تكليفات...) */
  badge?: number;
  /** سطر إرشادي قصير يشرح ما يجده العضو في الصفحة */
  hint?: string;
  /** قسم الدليل: استكشف، شارك... */
  section?: string;
};

const isActive = (path: string, href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + "/"));

type SpaceLink = { href: string; label: string; icon: keyof typeof icons; color?: string | null };

/** القائمة الجانبية القابلة للطي: تحفظ الحالة في ملف تعريف لتظهر بالحجم نفسه من أول عرض */
export function MemberSidebar({ items, spaces, initialCollapsed }: { items: MemberNavItem[]; spaces: SpaceLink[]; initialCollapsed: boolean }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  useEffect(() => {
    document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  }, [collapsed]);
  // اختصار لوحة المفاتيح: Ctrl/⌘ + B
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); setCollapsed((c) => !c); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <aside data-collapsed={collapsed || undefined}
      className={cn("k-sidebar sticky top-0 z-40 hidden h-dvh shrink-0 flex-col rounded-l-[2rem] transition-[width] duration-300 ease-out lg:flex", collapsed ? "w-[5.5rem]" : "w-72")}>
      <button type="button" onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed} aria-label={collapsed ? "توسيع القائمة" : "تصغير القائمة"} title={`${collapsed ? "توسيع" : "تصغير"} القائمة (Ctrl+B)`}
        className="absolute -left-3.5 top-10 z-10 grid size-7 place-items-center rounded-full border border-line bg-surface text-fg shadow-md transition hover:scale-110 hover:text-k-blue">
        {collapsed ? <PanelRightOpen className="size-4" /> : <PanelRightClose className="size-4" />}
      </button>
      <div className={cn("shrink-0 pb-5 pt-6", collapsed ? "flex justify-center px-3" : "px-5")}><KayanLogo compact={collapsed} /></div>
      <div className={cn("flex-1 pb-4", collapsed ? "overflow-visible px-3" : "overflow-y-auto overflow-x-hidden px-4")}>
        <SideNav items={items} collapsed={collapsed} />
      </div>
      {spaces.length > 0 && <div className={cn("shrink-0 border-t border-white/10 py-4", collapsed ? "px-3" : "px-4")}><SpaceLinks spaces={spaces} collapsed={collapsed} /></div>}
    </aside>
  );
}

/** تلميح يظهر بجانب الأيقونة عند طي القائمة */
function Tip({ children }: { children: ReactNode }) {
  return <span role="tooltip" className="pointer-events-none absolute right-full top-1/2 z-50 mr-3 -translate-y-1/2 whitespace-nowrap rounded-lg bg-k-navy px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg ring-1 ring-white/15 transition group-hover:opacity-100 group-focus-visible:opacity-100">{children}</span>;
}

/** دليل التنقل: أقسام بحسب ما يريد العضو فعله، مع سطر إرشادي لكل وجهة */
export function SideNav({ items, collapsed = false }: { items: MemberNavItem[]; collapsed?: boolean }) {
  const path = usePathname();
  const sections: { title?: string; items: MemberNavItem[] }[] = [];
  for (const i of items) {
    const last = sections[sections.length - 1];
    if (last && last.title === i.section) last.items.push(i); else sections.push({ title: i.section, items: [i] });
  }
  return (
    <nav aria-label="القائمة الرئيسية" className="space-y-4">
      {sections.map((s, si) => (
        <div key={si}>
          {s.title && (collapsed
            ? <div className="mx-auto mb-2 h-px w-8 bg-white/15" aria-hidden />
            : <div className="mb-1.5 px-3 text-[11px] font-bold tracking-wide text-k-teal/90">{s.title}</div>)}
          <ul className="space-y-1">
            {s.items.map((i) => {
              const I = icons[i.icon];
              const active = isActive(path, i.href, i.exact);
              return (
                <li key={i.href}>
                  <Link href={i.href} aria-current={active ? "page" : undefined} aria-label={collapsed ? `${i.label}${i.badge ? ` (${i.badge})` : ""}` : undefined}
                    className={cn("group relative flex items-center gap-3 rounded-2xl transition-all duration-200",
                      collapsed ? "justify-center p-3" : "px-3 py-2.5",
                      active ? "bg-gradient-to-l from-k-blue to-[#1593C4] text-white shadow-[0_8px_20px_-8px_rgba(8,126,174,.8)]" : "text-white/80 hover:bg-white/8 hover:text-white")}>
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition", active ? "bg-white/15" : "bg-white/5 group-hover:bg-white/10")}>
                      <I className="size-[18px]" />
                    </span>
                    {!collapsed && (
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block truncate text-[15px] font-semibold">{i.label}</span>
                        {i.hint && <span className={cn("block truncate text-[11.5px]", active ? "text-white/80" : "text-white/50 group-hover:text-white/70")}>{i.hint}</span>}
                      </span>
                    )}
                    {!!i.badge && (collapsed
                      ? <span className="absolute left-1.5 top-1.5 grid min-w-4.5 place-items-center rounded-full bg-k-orange px-1 text-[10px] font-bold text-k-navy ring-2 ring-k-navy">{i.badge}</span>
                      : <span className="grid min-w-5 place-items-center rounded-full bg-k-orange px-1.5 text-[11px] font-bold text-k-navy">{i.badge}</span>)}
                    {collapsed && <Tip>{i.label}{i.badge ? ` · ${i.badge}` : ""}</Tip>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** روابط المساحات الأخرى (لمن يحمل أكثر من دور) */
export function SpaceLinks({ spaces, collapsed = false }: { spaces: SpaceLink[]; collapsed?: boolean }) {
  if (!spaces.length) return null;
  return (
    <div>
      {!collapsed && <div className="mb-1.5 px-3 text-[11px] font-bold text-white/45">مساحاتي الأخرى</div>}
      <ul className="space-y-1">
        {spaces.map((s) => {
          const I = icons[s.icon];
          return <li key={s.href}><Link href={s.href} className={cn("group relative flex items-center gap-3 rounded-xl text-sm text-white/75 hover:bg-white/8 hover:text-white", collapsed ? "justify-center p-2.5" : "px-3 py-2")} aria-label={collapsed ? s.label : undefined}>
            <span className="grid size-7 shrink-0 place-items-center rounded-lg" style={{ background: s.color ?? "#087EAE" }}><I className="size-4 text-white" /></span>
            {!collapsed && <span className="truncate">{s.label}</span>}
            {collapsed && <Tip>{s.label}</Tip>}
          </Link></li>;
        })}
      </ul>
    </div>
  );
}

/** شريط تنقل سفلي للجوال (أهم الوجهات) */
export function BottomNav({ items }: { items: MemberNavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="تنقل سريع" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((i) => {
          const I = icons[i.icon];
          const active = isActive(path, i.href, i.exact);
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? "page" : undefined} className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active ? "text-k-blue" : "text-muted")}>
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", active && "bg-k-blue/12")}><I className="size-5" /></span>
                {i.label}
                {!!i.badge && <span className="absolute right-1/2 top-1 mr-[-1.4rem] grid min-w-4 place-items-center rounded-full bg-k-orange px-1 text-[9px] font-bold text-k-navy">{i.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
