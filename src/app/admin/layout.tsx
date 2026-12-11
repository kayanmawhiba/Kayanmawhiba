import { requireStaff } from "@/server/rbac";
import { unreadCount } from "@/server/services/notifications";
import { spacesFor } from "@/server/services/club-workspace";
import { Shell } from "@/components/shell";
import { ADMIN_NAV as NAV } from "@/lib/admin-nav";



export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, access } = await requireStaff();
  const [unread, spaces] = await Promise.all([unreadCount(user.id), spacesFor(access, "admin")]);
  const items = NAV.filter((n) => access.any(n.perm));
  return <Shell items={items} user={user} unread={unread} spaces={spaces} title="لوحة الإدارة" switchTo={{ href: "/app", label: "واجهة العضو" }}>{children}</Shell>;
}
