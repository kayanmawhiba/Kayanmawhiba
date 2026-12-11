import Link from "next/link";
import { icons, Bell, ChevronDown, Compass, LogOut, Mail, Search, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { KayanLogo } from "../brand";
import { Avatar } from "../ui";
import { MobileDrawer, ThemeSwitch } from "../client";
import { BottomNav, MemberSidebar, SideNav, SpaceLinks, type MemberNavItem } from "./nav";
import { logoutAction } from "@/app/actions/auth";
import type { Space } from "../shell";

export function MemberShell({ user, unread, invites, subtitle, items, mobileItems, spaces, collapsed, children }: {
  user: { fullName: string; avatarUrl: string | null }; unread: number; invites: number; subtitle: string;
  items: MemberNavItem[]; mobileItems: MemberNavItem[]; spaces?: Space[]; collapsed: boolean; children: ReactNode;
}) {
  const others = (spaces ?? []).filter((s) => !s.current);
  const firstName = user.fullName.split(" ")[0];
  const spaceLinks = others.map(({ href, label, icon, color }) => ({ href, label, icon, color }));
  return (
    <div className="flex min-h-dvh bg-bg">
      <MemberSidebar items={items} spaces={spaceLinks} initialCollapsed={collapsed} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line/60 bg-bg/85 backdrop-blur-xl">
          <div className="mx-auto flex h-[4.5rem] max-w-[1400px] items-center gap-3 px-4 md:px-6">
            <MobileDrawer panelClass="k-sidebar text-white" closeClass="btn text-white hover:bg-white/10">
              <div className="space-y-5 px-1 pb-6"><div className="px-2 pt-1"><KayanLogo /></div><SideNav items={items} /><SpaceLinks spaces={spaceLinks} /></div>
            </MobileDrawer>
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
                  <Link href="/app/diagnostic" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-surface-2"><Compass className="size-4" />ملفي التشخيصي وميولي</Link>
                  <div className="flex items-center justify-between rounded-xl px-3 py-2 text-sm sm:hidden"><span>الوضع الليلي</span><ThemeSwitch /></div>
                  {others.map((s) => <Link key={s.href} href={s.href} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-surface-2 lg:hidden">{(() => { const I = icons[s.icon]; return <I className="size-4" />; })()}{s.label}</Link>)}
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
