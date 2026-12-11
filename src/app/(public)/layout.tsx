import Link from "next/link";
import { Logo } from "@/components/brand";
import { ThemeToggle } from "@/components/client";
import { getCurrentUser } from "@/server/auth";
import { getSettings } from "@/server/services/settings";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [user, s] = await Promise.all([getCurrentUser(), getSettings()]);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-surface/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Logo />
          <nav className="hidden items-center gap-1 text-sm md:flex">
            <Link href="/#clubs" className="btn-ghost">الأندية والمجتمعات</Link>
            <Link href="/#journey" className="btn-ghost">رحلة العضو</Link>
            <Link href="/#events" className="btn-ghost">الفعاليات</Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? <Link href="/start" className="btn-primary">لوحتي</Link> : <>
              <Link href="/login" className="btn-ghost hidden sm:inline-flex">تسجيل الدخول</Link>
              {s.registration_open && <Link href="/join" className="btn-accent">انضم الآن</Link>}
            </>}
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted">
          <span>© {new Date().getFullYear()} {s.org_name}. جميع الحقوق محفوظة.</span>
          <div className="flex gap-4"><Link href="/terms">الشروط وسياسة الخصوصية</Link><a href={`mailto:${s.contact_email}`}>تواصل معنا</a></div>
        </div>
      </footer>
    </div>
  );
}
