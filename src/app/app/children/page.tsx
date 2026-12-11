import { and, desc, eq, inArray } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, Empty, PageHeader, statusTone } from "@/components/ui";
import { totalPoints } from "@/server/services/gamification";
import { ATTEND_STATUS, MEMBERSHIP_STATUS } from "@/lib/labels";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "أبنائي" };
/** واجهة ولي الأمر: متابعة الأبناء القاصرين المرتبطين بحسابه (قراءة فقط) */
export default async function ChildrenPage() {
  const user = await requireUser();
  const links = await db.select({ child: schema.users }).from(schema.guardians).innerJoin(schema.users, eq(schema.users.id, schema.guardians.memberUserId)).where(eq(schema.guardians.guardianUserId, user.id));
  if (!links.length) return <Empty title="لا يوجد أبناء مرتبطون بحسابك" hint="تربط الإدارة حساب ولي الأمر بحساب الابن عند الطلب" icon="Baby" />;
  return (
    <div className="space-y-6">
      <PageHeader title="أبنائي" subtitle="متابعة مشاركة أبنائك وحضورهم وإنجازاتهم" />
      {await Promise.all(links.map(async ({ child }) => {
        const [clubs, att, pts] = await Promise.all([
          db.select({ m: schema.memberships, name: schema.clubs.name }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId)).where(eq(schema.memberships.userId, child.id)),
          db.select({ a: schema.attendance, title: schema.eventComponents.title, at: schema.eventComponents.startAt }).from(schema.attendance).innerJoin(schema.eventComponents, eq(schema.eventComponents.id, schema.attendance.componentId)).where(eq(schema.attendance.userId, child.id)).orderBy(desc(schema.attendance.markedAt)).limit(10),
          totalPoints(child.id),
        ]);
        return (
          <Card key={child.id} title={<span className="flex items-center gap-3"><Avatar name={child.fullName} src={child.avatarUrl} size={36} />{child.fullName}</span>} actions={<Badge tone="amber">{pts} نقطة</Badge>}>
            <div className="grid gap-6 md:grid-cols-2">
              <div><div className="mb-2 text-sm font-semibold">العضويات</div>{clubs.map((c) => <div key={c.m.id} className="flex justify-between py-1 text-sm"><span>{c.name}</span><Badge tone={statusTone(c.m.status)}>{MEMBERSHIP_STATUS[c.m.status]}</Badge></div>)}</div>
              <div><div className="mb-2 text-sm font-semibold">آخر الحضور</div>{att.length === 0 ? <p className="text-sm text-muted">لا يوجد</p> : att.map((x) => <div key={x.a.id} className="flex justify-between py-1 text-sm"><span>{x.title} <span className="text-xs text-muted">{fmtDateTime(x.at)}</span></span><Badge tone={statusTone(x.a.status)}>{ATTEND_STATUS[x.a.status]}</Badge></div>)}</div>
            </div>
          </Card>);
      }))}
    </div>
  );
}
