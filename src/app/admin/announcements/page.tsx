import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { scopedLists, scopeName, scopeFilterIds } from "@/server/services/scope-lists";
import { Badge, Card, Empty, Field, PageHeader } from "@/components/ui";
import { ActionForm, ScopeSelect, Submit } from "@/components/client";
import { sendAnnouncement, moderatePost } from "@/app/actions/admin/config";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "الإعلانات والإشعارات" };

export default async function AnnouncementsAdmin() {
  const { access } = await requirePermission("announcements.manage");
  const lists = await scopedLists(access, "announcements.manage");
  const ids = scopeFilterIds(lists);
  const rows = await db.select({ p: schema.posts, author: schema.users.fullName }).from(schema.posts).innerJoin(schema.users, eq(schema.users.id, schema.posts.authorId))
    .where(and(eq(schema.posts.kind, "announcement"), ids ? (ids.length ? inArray(schema.posts.scopeId, ids) : sql`false`) : undefined))
    .orderBy(desc(schema.posts.createdAt)).limit(100);
  return (
    <div>
      <PageHeader title="الإعلانات والإشعارات" subtitle="انشر إعلاناً في صفحة النطاق و/أو أرسل إشعاراً لأعضائه" />
      <div className="grid gap-5 lg:grid-cols-5">
        <Card title="إعلان جديد" className="lg:col-span-2">
          <ActionForm action={sendAnnouncement} resetOnSuccess className="space-y-3">
            <Field label="الجمهور"><ScopeSelect lists={lists} allowPlatform={lists.all} /></Field>
            <Field label="العنوان"><input name="title" required className="input" /></Field>
            <Field label="النص"><textarea name="content" required rows={5} className="input" /></Field>
            <Field label="رابط الإشعار (اختياري)" hint="مثال: /app/events"><input name="link" dir="ltr" className="input" /></Field>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" name="post" defaultChecked className="accent-brand-600" />نشر في صفحة النطاق</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="pinned" className="accent-brand-600" />تثبيت</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="notify" defaultChecked className="accent-brand-600" />إرسال إشعار للأعضاء</label>
            </div>
            <Submit>نشر الإعلان</Submit>
          </ActionForm>
        </Card>
        <Card title="الإعلانات المنشورة" className="lg:col-span-3" bodyClass="p-0">
          {rows.length === 0 ? <div className="p-5"><Empty title="لا توجد إعلانات" icon="Megaphone" /></div> : (
            <ul className="divide-y divide-line">
              {rows.map(({ p, author }) => (
                <li key={p.id} className="p-4">
                  <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{p.title}</span><Badge tone="blue">{scopeName(lists, p.scopeType, p.scopeId)}</Badge>{p.pinned && <Badge tone="amber">مثبت</Badge>}{p.status === "hidden" && <Badge tone="red">مخفي</Badge>}</div>
                  <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-muted">{p.content}</p>
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted">{author} · {fmtDateTime(p.createdAt)}
                    <ActionForm action={moderatePost} inlineMsg={false} className="ms-auto"><input type="hidden" name="postId" value={p.id} /><input type="hidden" name="status" value={p.status === "hidden" ? "published" : "hidden"} /><Submit className="btn-ghost btn-sm" pendingText="...">{p.status === "hidden" ? "إظهار" : "إخفاء"}</Submit></ActionForm>
                  </div>
                </li>))}
            </ul>)}
        </Card>
      </div>
    </div>
  );
}
