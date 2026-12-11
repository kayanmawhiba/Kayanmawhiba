import Link from "next/link";
import { getSettings } from "@/server/services/settings";
import { cn } from "@/lib/utils";

/** نص التذييل المعتمد من الإعدادات بعد تعويض {year} و{org} */
export async function footerText() {
  const s = await getSettings();
  const fill = (t: string) => t.replaceAll("{year}", String(new Date().getFullYear())).replaceAll("{org}", s.org_name);
  return { text: fill(s.footer_text || "جميع الحقوق محفوظة © {year} {org}"), note: s.footer_note ? fill(s.footer_note) : "", email: s.contact_email };
}

/** التذييل الموحد لكل الواجهات (يُعدَّل نصه من إعدادات النظام) */
export async function SiteFooter({ variant = "app", className }: { variant?: "app" | "public"; className?: string }) {
  const f = await footerText();
  return (
    <footer className={cn(variant === "public" ? "border-t border-white/10 bg-k-navy-2 text-white/70" : "border-t border-line/70 text-muted", className)}>
      <div className={cn("mx-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm", variant === "public" ? "max-w-6xl px-4 py-6" : "max-w-[1400px] px-4 py-5 md:px-6")}>
        <div><span>{f.text}</span>{f.note && <span className="block text-xs opacity-80">{f.note}</span>}</div>
        <nav className="flex gap-5" aria-label="روابط التذييل">
          <Link href="/terms" className="hover:text-k-teal">الشروط وسياسة الخصوصية</Link>
          {f.email && <a href={`mailto:${f.email}`} className="hover:text-k-teal">تواصل معنا</a>}
        </nav>
      </div>
    </footer>
  );
}
