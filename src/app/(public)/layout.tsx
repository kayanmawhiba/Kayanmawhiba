import Link from "next/link";
import { KayanLogo } from "@/components/brand";
import { ThemeSwitch } from "@/components/client";
import { SiteFooter } from "@/components/site-footer";
import { getCurrentUser } from "@/server/auth";
import { getSettings } from "@/server/services/settings";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [user, s] = await Promise.all([getCurrentUser(), getSettings()]);
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="k-topbar sticky top-0 z-40 text-white">
        <div className="mx-auto flex h-[4.5rem] max-w-6xl items-center justify-between gap-4 px-4">
          <KayanLogo href="/" />
          <nav className="hidden items-center gap-1 text-sm font-medium md:flex" aria-label="روابط الصفحة">
            <Link href="/#journey" className="rounded-full px-4 py-2 text-white/80 hover:bg-white/10 hover:text-white">رحلة العضو</Link>
            <Link href="/#clubs" className="rounded-full px-4 py-2 text-white/80 hover:bg-white/10 hover:text-white">الأندية والمجالات</Link>
            <Link href="/#events" className="rounded-full px-4 py-2 text-white/80 hover:bg-white/10 hover:text-white">الفعاليات</Link>
          </nav>
          <div className="flex items-center gap-2">
            <div className="hidden sm:block"><ThemeSwitch onDark /></div>
            {user ? <Link href="/start" className="btn bg-white font-bold text-k-navy hover:bg-white/90">لوحتي</Link> : <>
              <Link href="/login" className="btn hidden text-white hover:bg-white/10 sm:inline-flex">تسجيل الدخول</Link>
              {s.registration_open && <Link href="/join" className="btn bg-k-orange font-bold text-k-navy hover:brightness-105">انضم الآن</Link>}
            </>}
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <SiteFooter variant="public" />
    </div>
  );
}
