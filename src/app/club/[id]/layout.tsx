import { requireClub } from "./guard";
import { unreadCount } from "@/server/services/notifications";
import { actionCounts, spacesFor } from "@/server/services/club-workspace";
import { Shell, type NavItem } from "@/components/shell";
import { DynIcon } from "@/components/ui";
import { TARGET_GENDER } from "@/lib/labels";

export default async function ClubLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, access, club } = await requireClub(id);
  const [unread, counts, spaces] = await Promise.all([unreadCount(user.id), actionCounts(id), spacesFor(access, id)]);
  const base = `/club/${id}`;
  const can = (p: Parameters<typeof access.can>[0]) => access.can(p, { clubId: id });
  const items: NavItem[] = [
    { href: base, label: "نظرة عامة", icon: "LayoutDashboard", exact: true, section: "النادي" },
    { href: `${base}/requests`, label: `الطلبات${counts.joinReqs + counts.specReqs + counts.apps + counts.regs ? ` (${counts.joinReqs + counts.specReqs + counts.apps + counts.regs})` : ""}`, icon: "Inbox", section: "النادي" },
    { href: `${base}/members`, label: "الأعضاء", icon: "Users", section: "النادي" },
    { href: `${base}/structure`, label: "المجالات والمجموعات", icon: "Shapes", section: "التشغيل" },
    { href: `${base}/events`, label: "الفعاليات والحضور", icon: "CalendarDays", section: "التشغيل" },
    { href: `${base}/community`, label: `المجتمع والإعلانات${counts.posts + counts.reports ? ` (${counts.posts + counts.reports})` : ""}`, icon: "Megaphone", section: "التشغيل" },
    ...(can("reports.view") ? [{ href: `${base}/report`, label: "تقرير النادي", icon: "ChartColumn", section: "المتابعة" } as NavItem] : []),
    ...(can("clubs.manage") ? [{ href: `${base}/settings`, label: "إعدادات النادي", icon: "Settings", section: "المتابعة" } as NavItem] : []),
  ];
  const header = (
    <div className="mx-4 mb-3 overflow-hidden rounded-xl text-white" style={{ background: `linear-gradient(135deg, ${club.color}, #0B1F3A)` }}>
      <div className="flex items-center gap-2.5 p-3">
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/15">
          {club.logoUrl ? <img src={club.logoUrl} alt="" className="size-full object-cover" /> : <DynIcon name="Building" className="size-5" />}
        </span>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{club.name}</div>
          <div className="text-[11px] text-white/75">مساحة مدير النادي · {TARGET_GENDER[club.targetGender]}</div>
        </div>
      </div>
    </div>
  );
  return <Shell items={items} user={user} unread={unread} spaces={spaces} header={header} switchTo={{ href: "/app", label: "واجهة العضو" }}>{children}</Shell>;
}
