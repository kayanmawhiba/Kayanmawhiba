import Link from "next/link";
import { icons, Bell, ChevronDown, LogOut, Mail, Search, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { KayanLogo } from "../brand";
import { Avatar } from "../ui";
import { MobileDrawer, ThemeSwitch } from "../client";
import { BottomNav, SideNav, type MemberNavItem } from "./nav";
import { logoutAction } from "@/app/actions/auth";
import type { Space } from "../shell";

/** مشهد ليلي زخرفي أسفل القائمة الجانبية (تلسكوب ونجوم وتلال) */
function NightScene() {
  return (
    <svg viewBox="0 0 280 200" className="pointer-events-none w-full" aria-hidden>
      <defs>
        <linearGradient id="hill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3B3A8F" /><stop offset="1" stopColor="#1B2A5E" /></linearGradient>
        <linearGradient id="hill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5B47C9" stopOpacity=".9" /><stop offset="1" stopColor="#2A2F78" /></linearGradient>
        <radialGradient id="glow" cx=".3" cy=".4" r=".6"><stop offset="0" stopColor="#7950E8" stopOpacity=".45" /><stop offset="1" stopColor="#7950E8" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="280" height="200" fill="url(#glow)" />
      {[[40, 40, 1.6], [90, 22, 1.1], [150, 50, 1.4], [210, 30, 1], [250, 70, 1.5], [120, 90, 1], [60, 100, 1.2], [230, 110, .9]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#fff" className="animate-twinkle" style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
      <path d="M70 62l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" opacity=".9" />
      <path d="M0 160 C60 120 110 150 160 128 C210 106 245 130 280 118 L280 200 L0 200 Z" fill="url(#hill2)" />
      <path d="M0 178 C70 150 130 176 190 158 C230 146 260 160 280 154 L280 200 L0 200 Z" fill="url(#hill1)" />
      {/* تلسكوب */}
      <g transform="translate(70 92)" fill="#0B1533">
        <rect x="-4" y="18" width="46" height="13" rx="4" transform="rotate(-32 20 24)" />
        <rect x="36" y="2" width="10" height="17" rx="2" transform="rotate(-32 20 24)" />
        <path d="M18 38 L4 74 M22 38 L22 76 M26 38 L40 74" stroke="#0B1533" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="22" cy="37" r="4.5" />
      </g>
    </svg>
  );
}

export function MemberShell({ user, unread, invites, subtitle, items, mobileItems, spaces, children }: {
  user: { fullName: string; avatarUrl: string | null }; unread: number; invites: number; subtitle: string;
  items: MemberNavItem[]; mobileItems: MemberNavItem[]; spaces?: Space[]; children: ReactNode;
}) {
  const others = (spaces ?? []).filter((s) => !s.current);
  const firstName = user.fullName.split(" ")[0];
  const side = (
    <>
      <div className="px-2 pb-6 pt-2"><KayanLogo /></div>
      <SideNav items={items} />
      {others.length > 0 && (
        <div className="mt-6 border-t border-white/10 pt-4">
          <div className="mb-2 px-4 text-[11px] font-semibold text-white/50">مساحاتي الأخرى</div>
          <ul className="space-y-1">
            {others.map((s) => {
              const I = icons[s.icon];
              return <li key={s.href}><Link href={s.href} className="flex items-center gap-3 rounded-xl px-4 py-2 text-sm text-white/75 hover:bg-white/8 hover:text-white">
                <span className="grid size-6 place-items-center rounded-md" style={{ background: s.color ?? "#087EAE" }}><I className="size-3.5 text-white" /></span>{s.label}</Link></li>;
            })}
          </ul>
        </div>
      )}
    </>
  );
  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="k-sidebar sticky top-0 hidden h-dvh w-72 shrink-0 flex-col overflow-hidden rounded-l-[2rem] lg:flex">
        <div className="flex-1 overflow-y-auto px-4 pt-6">{side}</div>
        <div className="-mb-1 shrink-0"><NightScene /></div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line/60 bg-bg/85 backdrop-blur-xl">
          <div className="mx-auto flex h-[4.5rem] max-w-[1400px] items-center gap-3 px-4 md:px-6">
            <MobileDrawer panelClass="k-sidebar text-white" closeClass="btn text-white hover:bg-white/10">{side}</MobileDrawer>
            <form action="/app/search" role="search" className="relative hidden max-w-xl flex-1 md:block">
              <Search className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
              <input name="q" type="search" aria-label="بحث" placeholder="ابحث عن فعالية، مجتمع، مجال أو محتوى..." className="h-12 w-full rounded-full border border-line bg-surface pr-12 pl-4 text-sm shadow-[0_4px_16px_-10px_rgba(20,43,85,.25)] outline-none transition placeholder:text-muted/80 focus:border-k-blue focus:ring-4 focus:ring-k-blue/15" />
            </form>
            <div className="flex-1 md:hidden" />
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              <Link href="/app/search" aria-label="بحث" className="btn-ghost size-10 !p-0 rounded-full md:hidden"><Search className="size-5" /></Link>
              <div className="hidden sm:block"><ThemeSwitch /></div>
              <Link href="/app/notifications?tab=invites" aria-label={`الدعوات والإعلانات${invites ? ` (${invites})` : ""}`} title="الدعوات والإعلانات" className="btn-ghost relative size-11 !p-0 rounded-full">
                <Mail className="size-[22px]" />
                {invites > 0 && <span className="absolute -top-0.5 -left-0.5 grid min-w-5 place-items-center rounded-full bg-k-violet px-1 text-[10px] font-bold text-white ring-2 ring-bg">{invites}</span>}
              </Link>
              <Link href="/app/notifications" aria-label={`الإشعارات${unread ? ` (${unread} غير مقروء)` : ""}`} title="الإشعارات" className="btn-ghost relative size-11 !p-0 rounded-full">
                <Bell className="size-[22px]" />
                {unread > 0 && <span className="absolute -top-0.5 -left-0.5 grid min-w-5 place-items-center rounded-full bg-k-orange px-1 text-[10px] font-bold text-k-navy ring-2 ring-bg">{unread > 99 ? "99+" : unread}</span>}
              </Link>
              <details data-user-menu className="group relative">
                <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-full p-1 pl-2 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                  <Avatar name={user.fullName} src={user.avatarUrl} size={44} className="ring-k-blue/30" />
                  <span className="hidden text-start leading-tight sm:block">
                    <span className="block text-sm font-bold">{user.fullName.split(" ").slice(0, 2).join(" ")}</span>
                    <span className="block max-w-40 truncate text-xs text-muted">{subtitle}</span>
                  </span>
                  <ChevronDown className="hidden size-4 text-muted transition group-open:rotate-180 sm:block" />
                </summary>
                <div className="k-card absolute left-0 top-full z-50 mt-2 w-60 p-2">
                  <div className="px-3 py-2 text-sm"><div className="font-semibold">{firstName}</div><div className="text-xs text-muted">{subtitle}</div></div>
                  <Link href="/app/profile" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-surface-2"><UserRound className="size-4" />ملفي الشخصي</Link>
                  <div className="flex items-center justify-between rounded-xl px-3 py-2 text-sm sm:hidden"><span>الوضع الليلي</span><ThemeSwitch /></div>
                  {others.map((s) => <Link key={s.href} href={s.href} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-surface-2">{(() => { const I = icons[s.icon]; return <I className="size-4" />; })()}{s.label}</Link>)}
                  <form action={logoutAction}><button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"><LogOut className="size-4" />تسجيل الخروج</button></form>
                </div>
              </details>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-6 md:px-6 lg:pb-10">{children}</main>
      </div>
      <BottomNav items={mobileItems} />
    </div>
  );
}
