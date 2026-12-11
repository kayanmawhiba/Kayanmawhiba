import Link from "next/link";
import { SiteFooter } from "./site-footer";
import { icons, Bell, LogOut, Shield, LayoutGrid } from "lucide-react";
import { Logo } from "./brand";
import { Avatar } from "./ui";
import { ThemeToggle, MobileDrawer } from "./client";
import { NavLink } from "./nav-link";
import { logoutAction } from "@/app/actions/auth";
import type { ReactNode } from "react";

export type NavItem = { href: string; label: string; icon: keyof typeof icons; exact?: boolean; section?: string };

function NavList({ items }: { items: NavItem[] }) {
  const sections = [...new Set(items.map((i) => i.section ?? ""))];
  return (
    <nav className="space-y-5">
      {sections.map((sec) => (
        <div key={sec}>
          {sec && <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted/80">{sec}</div>}
          <ul className="space-y-0.5">
            {items.filter((i) => (i.section ?? "") === sec).map((i) => {
              const I = icons[i.icon];
              return <li key={i.href}><NavLink href={i.href} exact={i.exact}><I className="size-[18px]" />{i.label}</NavLink></li>;
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export type Space = { href: string; label: string; icon: keyof typeof icons; color?: string | null; current?: boolean };

/** مبدّل مساحات العمل (الإدارة / أنديتي / واجهة العضو) */
function SpaceList({ spaces }: { spaces: Space[] }) {
  return (
    <div>
      <div className="mb-1.5 px-1 text-[11px] font-semibold text-muted/80">مساحاتي</div>
      <ul className="space-y-1">
        {spaces.map((s) => {
          const I = icons[s.icon];
          return (
            <li key={s.href}>
              <Link href={s.href} aria-current={s.current ? "page" : undefined}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition ${s.current ? "bg-surface-2 font-semibold" : "text-muted hover:bg-surface-2 hover:text-ink"}`}>
                <span className="grid size-6 shrink-0 place-items-center rounded-md text-white" style={{ background: s.color ?? "#12305A" }}><I className="size-3.5" /></span>
                <span className="truncate">{s.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Shell({ items, user, unread, switchTo, children, title, spaces, header }: {
  items: NavItem[]; user: { fullName: string; avatarUrl: string | null; email: string }; unread: number;
  switchTo?: { href: string; label: string; admin?: boolean }; children: ReactNode; title?: string;
  spaces?: Space[]; header?: ReactNode;
}) {
  const showSpaces = spaces && spaces.length > 1;
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-l border-line bg-surface lg:flex">
        <div className="flex h-16 items-center px-5"><Logo /></div>
        {header ?? (title && <div className="mx-4 mb-2 rounded-lg bg-navy-900 px-3 py-1.5 text-center text-xs font-semibold text-white dark:bg-brand-600">{title}</div>)}
        <div className="flex-1 overflow-y-auto px-3 py-2"><NavList items={items} /></div>
        {showSpaces && <div className="border-t border-line p-3"><SpaceList spaces={spaces} /></div>}
        {!showSpaces && switchTo && (
          <div className="border-t border-line p-3">
            <Link href={switchTo.href} className="btn-outline w-full">{switchTo.admin ? <Shield className="size-4" /> : <LayoutGrid className="size-4" />}{switchTo.label}</Link>
          </div>
        )}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface/85 px-4 backdrop-blur-xl md:px-6">
          <div className="flex items-center gap-2">
            <MobileDrawer>
              <div className="mb-4"><Logo /></div>
              {header ?? (title && <div className="mb-3 rounded-lg bg-navy-900 px-3 py-1.5 text-center text-xs font-semibold text-white">{title}</div>)}
              <NavList items={items} />
              {showSpaces && <div className="mt-4 border-t border-line pt-4"><SpaceList spaces={spaces} /></div>}
              {!showSpaces && switchTo && <Link href={switchTo.href} className="btn-outline mt-4 w-full">{switchTo.label}</Link>}
            </MobileDrawer>
            <div className="lg:hidden"><Logo compact /></div>
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link href="/app/notifications" aria-label="الإشعارات" className="btn-ghost relative size-10 !p-0 rounded-full">
              <Bell className="size-5" />
              {unread > 0 && <span className="absolute -top-0.5 -left-0.5 grid min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-navy-900">{unread > 99 ? "99+" : unread}</span>}
            </Link>
            <Link href="/app/profile" className="flex items-center gap-2 rounded-full p-1 pl-3 hover:bg-surface-2">
              <Avatar name={user.fullName} src={user.avatarUrl} size={34} />
              <span className="hidden text-sm font-medium sm:block">{user.fullName.split(" ")[0]}</span>
            </Link>
            <form action={logoutAction}><button className="btn-ghost size-10 !p-0 rounded-full" aria-label="تسجيل الخروج" title="تسجيل الخروج"><LogOut className="size-5" /></button></form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
        <SiteFooter />
      </div>
    </div>
  );
}
