import { desc, inArray, sql } from "drizzle-orm";
import { ExternalLink, FileText, Link2 } from "lucide-react";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { scopedLists, scopeName, scopeFilterIds } from "@/server/services/scope-lists";
import { Badge, Card, Empty, Field, PageHeader } from "@/components/ui";
import { ActionForm, ScopeSelect, Submit } from "@/components/client";
import { saveLibraryItem, deleteLibraryItem } from "@/app/actions/admin/config";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "المحتوى والمكتبة" };
const TYPES: Record<string, string> = { link: "رابط", video: "فيديو", article: "مقال", file: "ملف" };

export default async function ContentAdmin() {
  const { access } = await requirePermission("content.manage");
  const lists = await scopedLists(access, "content.manage");
  const ids = scopeFilterIds(lists);
  const items = await db.select().from(schema.libraryItems)
    .where(ids ? (ids.length ? inArray(schema.libraryItems.scopeId, ids) : sql`false`) : undefined)
    .orderBy(desc(schema.libraryItems.createdAt)).limit(300);
  return (
    <div>
      <PageHeader title="المحتوى والمكتبة" subtitle="مصادر تعليمية تظهر في «مكتبتي» لأعضاء النطاق المحدد" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="إضافة مصدر" className="lg:col-span-1">
          <ActionForm action={saveLibraryItem} resetOnSuccess className="space-y-3">
            <Field label="العنوان"><input name="title" required className="input" /></Field>
            <Field label="الوصف"><textarea name="description" rows={2} className="input" /></Field>
            <Field label="النطاق"><ScopeSelect lists={lists} allowPlatform={lists.all} /></Field>
            <Field label="النوع"><select name="type" className="input">{Object.entries(TYPES).filter(([k]) => k !== "file").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="الرابط" hint="أو ارفع ملفاً بدلاً من الرابط"><input name="url" dir="ltr" placeholder="https://" className="input" /></Field>
            <Field label="ملف (PDF / صورة / مستند)"><input type="file" name="file" className="input" /></Field>
            <Submit>إضافة إلى المكتبة</Submit>
          </ActionForm>
        </Card>
        <Card title={`المصادر (${items.length})`} className="lg:col-span-2" bodyClass="p-0">
          {items.length === 0 ? <div className="p-5"><Empty title="لا توجد مصادر بعد" icon="LibraryBig" /></div> : (
            <ul className="divide-y divide-line">
              {items.map((i) => (
                <li key={i.id} className="flex items-start gap-3 p-4">
                  <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">{i.type === "file" ? <FileText className="size-5" /> : <Link2 className="size-5" />}</div>
                  <div className="min-w-0 flex-1">
                    <a href={i.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">{i.title} <ExternalLink className="inline size-3" /></a>
                    {i.description && <p className="text-sm text-muted">{i.description}</p>}
                    <div className="mt-1 flex flex-wrap gap-1.5 text-xs"><Badge tone="teal">{TYPES[i.type] ?? i.type}</Badge><Badge>{scopeName(lists, i.scopeType, i.scopeId)}</Badge><span className="text-muted">{fmtDate(i.createdAt)}</span></div>
                  </div>
                  <ActionForm action={deleteLibraryItem} inlineMsg={false} confirm="حذف المصدر؟"><input type="hidden" name="id" value={i.id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">حذف</Submit></ActionForm>
                </li>))}
            </ul>)}
        </Card>
      </div>
    </div>
  );
}
