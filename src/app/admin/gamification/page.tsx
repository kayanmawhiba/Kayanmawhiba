import Link from "next/link";
import { asc, desc, eq, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Card, DynIcon, Empty, Field, PageHeader, Tabs, TableWrap, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { LookupTable } from "@/components/admin/lookup-table";
import { saveBadge, deleteBadge } from "@/app/actions/admin/config";
import { verifyAchievement } from "@/app/actions/admin/people";
import { ACH_KIND, ACH_STATUS, BADGE_METRIC } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "الإنجازات والشهادات" };

export default async function GamificationAdmin({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "achievements" } = await searchParams;
  await requirePermission("gamification.manage");
  const [{ c: pendingAch }] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.achievements).where(eq(schema.achievements.status, "pending"));
  const tabs = [
    { key: "achievements", label: "توثيق الإنجازات", href: "?tab=achievements", count: pendingAch },
    { key: "badges", label: "الشارات", href: "?tab=badges" }, { key: "rules", label: "قواعد النقاط", href: "?tab=rules" },
    { key: "levels", label: "المستويات", href: "?tab=levels" }, { key: "certificates", label: "الشهادات الصادرة", href: "?tab=certificates" },
  ];
  return (
    <div>
      <PageHeader title="الإنجازات والتحفيز" subtitle="كل قواعد النقاط والشارات والمستويات قابلة للتهيئة — لا قواعد ثابتة في الشفرة" />
      <Tabs active={tab} tabs={tabs} />
      {tab === "achievements" && await (async () => {
        const rows = await db.select({ a: schema.achievements, name: schema.users.fullName }).from(schema.achievements).innerJoin(schema.users, eq(schema.users.id, schema.achievements.userId)).orderBy(sql`${schema.achievements.status} = 'pending' desc`, desc(schema.achievements.createdAt)).limit(200);
        if (!rows.length) return <Empty title="لا توجد إنجازات مسجلة" icon="Trophy" />;
        return <TableWrap><table className="table"><thead><tr><th>العضو</th><th>الإنجاز</th><th>النوع</th><th>التاريخ</th><th>الدليل</th><th>الحالة</th><th></th></tr></thead><tbody>
          {rows.map(({ a, name }) => <tr key={a.id}>
            <td><Link href={`/admin/members/${a.userId}`} className="hover:underline">{name}</Link></td>
            <td><div className="font-medium">{a.title}</div>{a.description && <div className="line-clamp-2 text-xs text-muted">{a.description}</div>}</td>
            <td>{ACH_KIND[a.kind] ?? a.kind}</td><td>{a.achievedAt ? fmtDate(a.achievedAt) : "—"}</td>
            <td>{a.evidenceUrl ? <a href={a.evidenceUrl} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:underline">عرض</a> : "—"}</td>
            <td><Badge tone={statusTone(a.status)}>{ACH_STATUS[a.status]}</Badge></td>
            <td><div className="flex gap-1">
              {a.status !== "verified" && <ActionForm action={verifyAchievement} inlineMsg={false}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="verified" /><Submit className="btn-primary btn-sm" pendingText="...">توثيق</Submit></ActionForm>}
              {a.status !== "rejected" && <ActionForm action={verifyAchievement} inlineMsg={false}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="rejected" /><Submit className="btn-outline btn-sm" pendingText="...">رفض</Submit></ActionForm>}
            </div></td></tr>)}
        </tbody></table></TableWrap>;
      })()}
      {tab === "badges" && await (async () => {
        const rows = await db.select({ b: schema.badges, holders: sql<number>`(select count(*)::int from user_badges ub where ub.badge_id = ${schema.badges.id})` }).from(schema.badges).orderBy(asc(schema.badges.createdAt));
        const form = (b?: (typeof rows)[number]["b"]) => (
          <ActionForm action={saveBadge} resetOnSuccess={!b} className="grid items-end gap-2 sm:grid-cols-6">
            {b && <input type="hidden" name="id" value={b.id} />}
            <Field label="الاسم" className="sm:col-span-2"><input name="name" required defaultValue={b?.name} className="input" /></Field>
            <Field label="الأيقونة (Lucide)"><input name="icon" dir="ltr" defaultValue={b?.icon ?? "award"} className="input" /></Field>
            <Field label="اللون"><input type="color" name="color" defaultValue={b?.color ?? "#F59E0B"} className="input h-10 !p-1" /></Field>
            <Field label="معيار المنح"><select name="metric" defaultValue={b?.rule.metric ?? "manual"} className="input">{Object.entries(BADGE_METRIC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="الحد الأدنى"><input type="number" name="min" min={1} defaultValue={b?.rule.min ?? 1} className="input" /></Field>
            <Field label="الوصف" className="sm:col-span-5"><input name="description" defaultValue={b?.description ?? ""} className="input" /></Field>
            <div className="flex items-center gap-2"><label className="flex items-center gap-1 text-xs"><input type="checkbox" name="active" defaultChecked={b?.active ?? true} className="accent-brand-600" />فعّالة</label><Submit className="btn-outline btn-sm">{b ? "حفظ" : "إضافة"}</Submit></div>
          </ActionForm>);
        return <div className="space-y-3">
          <p className="text-sm text-muted">الشارات ذات المعيار الآلي تُمنح تلقائياً عند بلوغ العضو الحد الأدنى. الشارات اليدوية تُمنح من صفحة العضو.</p>
          {rows.map(({ b, holders }) => <div key={b.id} className="card p-4">
            <div className="mb-3 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl text-white" style={{ background: b.color }}><DynIcon name={b.icon} className="size-5" /></span><div><div className="font-semibold">{b.name}</div><div className="text-xs text-muted">{holders} عضو حصلوا عليها</div></div>
              <ActionForm action={deleteBadge} inlineMsg confirm="حذف الشارة؟ ستُسحب من جميع الأعضاء." className="ms-auto"><input type="hidden" name="id" value={b.id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">حذف</Submit></ActionForm></div>
            {form(b)}</div>)}
          <Card title="شارة جديدة">{form()}</Card>
        </div>;
      })()}
      {tab === "rules" && <Card title="قواعد احتساب النقاط" actions={<span className="text-xs text-muted">المفتاح (action) يربط القاعدة بالحدث في النظام</span>}>
        <LookupTable entity="pointRules" rows={await db.select().from(schema.pointRules).orderBy(asc(schema.pointRules.action))} cols={[{ key: "name", label: "الوصف" }, { key: "action", label: "المفتاح", dir: "ltr" }, { key: "points", label: "النقاط", type: "number", width: "100px" }, { key: "dailyCap", label: "حد يومي", type: "number", width: "100px" }, { key: "active", label: "فعّالة", type: "bool", width: "60px" }]} />
        <p className="mt-3 text-xs text-muted">مفاتيح الأحداث المدعومة: application_accepted, diagnostic_completed, event_attended, certificate_earned, post_created, comment_created, project_created, assignment_submitted, achievement_verified — يمكنك تعطيل أي قاعدة أو تغيير نقاطها أو حدها اليومي.</p>
      </Card>}
      {tab === "levels" && <Card title="المستويات (حسب مجموع النقاط)"><LookupTable entity="levels" rows={await db.select().from(schema.levels).orderBy(asc(schema.levels.minPoints))} cols={[{ key: "name", label: "اسم المستوى" }, { key: "minPoints", label: "يبدأ من (نقطة)", type: "number" }, { key: "color", label: "اللون", type: "color" }]} /></Card>}
      {tab === "certificates" && await (async () => {
        const rows = await db.select({ c: schema.certificates, name: schema.users.fullName }).from(schema.certificates).innerJoin(schema.users, eq(schema.users.id, schema.certificates.userId)).orderBy(desc(schema.certificates.issuedAt)).limit(300);
        if (!rows.length) return <Empty title="لم تصدر شهادات بعد" hint="تصدر الشهادات من تبويب «المخرجات» في صفحة الفعالية" icon="Award" />;
        return <TableWrap><table className="table"><thead><tr><th>العضو</th><th>الشهادة</th><th>نسبة الحضور</th><th>التاريخ</th><th>رمز التحقق</th></tr></thead><tbody>
          {rows.map(({ c, name }) => <tr key={c.id}><td>{name}</td><td>{c.eventId ? <Link href={`/admin/events/${c.eventId}`} className="hover:underline">{c.title}</Link> : c.title}</td><td>{c.attendanceRate != null ? `${c.attendanceRate}%` : "—"}</td><td>{fmtDate(c.issuedAt)}</td><td><Link href={`/verify/${c.code}`} target="_blank" className="font-mono text-xs text-brand-600" dir="ltr">{c.code}</Link></td></tr>)}
        </tbody></table></TableWrap>;
      })()}
    </div>
  );
}
