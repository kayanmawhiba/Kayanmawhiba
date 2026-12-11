import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, light, compact }: { className?: string; light?: boolean; compact?: boolean }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", className)} aria-label="نادي كيان موهبة الافتراضي">
      <svg viewBox="0 0 40 40" className="size-9 shrink-0" aria-hidden>
        <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2563EB" /><stop offset="1" stopColor="#0E9FB0" /></linearGradient></defs>
        <rect width="40" height="40" rx="11" fill="url(#lg)" />
        <path d="M20 8l3.2 7.4 8 .7-6.1 5.3 1.8 7.9L20 25.2l-6.9 4.1 1.8-7.9-6.1-5.3 8-.7z" fill="#fff" opacity=".95" />
        <circle cx="20" cy="20" r="3" fill="#F5A524" />
      </svg>
      {!compact && (
        <span className="leading-tight">
          <span className={cn("block text-[15px] font-bold", light ? "text-white" : "text-ink")}>نادي كيان موهبة</span>
          <span className={cn("block text-[11px]", light ? "text-white/70" : "text-muted")}>المنصة الافتراضية</span>
        </span>
      )}
    </Link>
  );
}
