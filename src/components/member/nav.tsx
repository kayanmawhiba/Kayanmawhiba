"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "lucide-react";
import { cn } from "@/lib/utils";

export type MemberNavItem = { href: string; label: string; icon: keyof typeof icons; exact?: boolean; badge?: number };

const isActive = (path: string, href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + "/"));

/** روابط القائمة الجانبية الكحلية */
export function SideNav({ items }: { items: MemberNavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="القائمة الرئيسية">
      <ul className="space-y-1">
        {items.map((i) => {
          const I = icons[i.icon];
          const active = isActive(path, i.href, i.exact);
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? "page" : undefined}
                className={cn("group flex items-center gap-3.5 rounded-2xl px-4 py-3 text-[15px] font-medium transition",
                  active ? "bg-gradient-to-l from-k-blue to-[#1593C4] text-white shadow-[0_8px_20px_-8px_rgba(8,126,174,.8)]" : "text-white/80 hover:bg-white/8 hover:text-white")}>
                <I className={cn("size-5 shrink-0", active ? "" : "text-white/70 group-hover:text-white")} />
                <span className="flex-1">{i.label}</span>
                {!!i.badge && <span className="grid min-w-5 place-items-center rounded-full bg-k-orange px-1.5 text-[11px] font-bold text-k-navy">{i.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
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
              <Link href={i.href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active ? "text-k-blue" : "text-muted")}>
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", active && "bg-k-blue/12")}><I className="size-5" /></span>
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
