import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { scopedLists, scopeName, scopeFilterIds } from "@/server/services/scope-lists";
import { Avatar, Badge, Card, Empty, PageHeader, Tabs } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { moderatePost, dismissReport } from "@/app/actions/admin/config";
import { fmtDateTime } from "@/lib/utils";
import { POST_KIND } from "@/lib/labels";

export const metadata = { title: "الإشراف على المحتوى" };

export default async function ModerationAdmin({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "pending" } = await searchParams;
  const { access } = await requirePermission("moderation.manage");
  const lists = await scopedLists(access, "moderation.manage");
  const ids = scopeFilterIds(lists);
  const scopeCond = ids ? (ids.length ? inArray(schema.posts.scopeId, ids) : sql`false`) : undefined;
  const pending = await db.select({ p: schema.posts, author: schema.users.fullName, avatar: schema.users.avatarUrl }).from(schema.posts).innerJoin(schema.users, eq(schema.users.id, schema.posts.authorId))
    .where(and(eq(schema.posts.status, "pending"), scopeCond)).orderBy(desc(schema.posts.createdAt)).limit(100);
  const reports = await db.select({ r: schema.contentReports, reporter: schema.users.fullName, p: schema.posts }).from(schema.contentReports)
    .innerJoin(schema.users, eq(schema.users.id, schema.contentReports.reporterId))
    .leftJoin(schema.posts, eq(schema.posts.id, schema.contentReports.entityId))
    .where(and(eq(schema.contentReports.status, "open"), ids ? (ids.length ? inArray(schema.posts.scopeId, ids) : sql`false`) : undefined))
    .orderBy(desc(schema.contentReports.createdAt)).limit(100);
  return (
    <div>
      <PageHeader title="الإشراف على المحتوى" subtitle="مراجعة مشاركات القاصرين قبل النشر، ومعالجة البلاغات" />
      <Tabs active={tab} tabs={[{ key: "pending", label: "بانتظار المراجعة", href: "?tab=pending", count: pending.length }, { key: "reports", label: "البلاغات", href: "?tab=reports", count: reports.length }]} />
      {tab === "pending" && (pending.length === 0 ? <Empty title="لا توجد مشاركات بانتظار المراجعة" icon="ShieldCheck" /> : (
        <div className="space-y-3">{pending.map(({ p, author, avatar }) => (
          <Card key={p.id}>
            <div className="flex items-start gap-3"><Avatar name={author} src={avatar} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm"><b>{author}</b><Badge>{POST_KIND[p.kind] ?? p.kind}</Badge><Badge tone="blue">{scopeName(lists, p.scopeType, p.scopeId)}</Badge><span className="text-xs text-muted">{fmtDateTime(p.createdAt)}</span></div>
                {p.title && <div className="mt-1 font-semibold">{p.title}</div>}
                <p className="mt-1 whitespace-pre-line text-sm">{p.content}</p>
                {p.attachments.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{p.attachments.map((a) => <a key={a.url} href={a.url} target="_blank" className="chip">{a.name}</a>)}</div>}
              </div>
              <div className="flex flex-col gap-1">
                <ActionForm action={moderatePost} inlineMsg={false}><input type="hidden" name="postId" value={p.id} /><input type="hidden" name="status" value="published" /><Submit className="btn-primary btn-sm" pendingText="...">اعتماد ونشر</Submit></ActionForm>
                <ActionForm action={moderatePost} inlineMsg={false}><input type="hidden" name="postId" value={p.id} /><input type="hidden" name="status" value="hidden" /><Submit className="btn-outline btn-sm" pendingText="...">رفض</Submit></ActionForm>
              </div>
            </div>
          </Card>))}</div>))}
      {tab === "reports" && (reports.length === 0 ? <Empty title="لا توجد بلاغات مفتوحة" icon="ShieldCheck" /> : (
        <div className="space-y-3">{reports.map(({ r, reporter, p }) => (
          <Card key={r.id}>
            <div className="text-xs text-muted">بلاغ من {reporter} · {fmtDateTime(r.createdAt)}</div>
            <div className="mt-1 text-sm"><b>السبب:</b> {r.reason || "—"}</div>
            {p ? <blockquote className="mt-2 rounded-xl border border-line bg-surface-2/60 p-3 text-sm">{p.content}</blockquote> : <div className="mt-2 text-sm text-muted">المحتوى محذوف أو تعليق</div>}
            <div className="mt-3 flex gap-2">
              {p && p.status !== "hidden" && <ActionForm action={moderatePost} inlineMsg={false}><input type="hidden" name="postId" value={p.id} /><input type="hidden" name="status" value="hidden" /><Submit className="btn-danger btn-sm" pendingText="...">إخفاء المحتوى</Submit></ActionForm>}
              <ActionForm action={dismissReport} inlineMsg={false}><input type="hidden" name="id" value={r.id} /><Submit className="btn-outline btn-sm" pendingText="...">تجاهل البلاغ</Submit></ActionForm>
            </div>
          </Card>))}</div>))}
    </div>
  );
}
