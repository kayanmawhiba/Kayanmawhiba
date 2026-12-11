import { and, desc, eq, inArray, or } from "drizzle-orm";
import { ExternalLink, FileText, PlayCircle, Newspaper, Link2 } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { memberScopes } from "@/server/services/events";
import { Badge, Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "مكتبتي" };
const ICON = { file: FileText, video: PlayCircle, article: Newspaper, link: Link2 } as Record<string, typeof FileText>;
const TYPE: Record<string, string> = { file: "ملف", video: "فيديو", article: "مقال", link: "رابط" };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const user = await requireUser();
  const sc = await memberScopes(user.id);
  const conds = [eq(schema.libraryItems.scopeType, "platform")];
  if (sc.clubIds.length) conds.push(and(eq(schema.libraryItems.scopeType, "club"), inArray(schema.libraryItems.scopeId, sc.clubIds))!);
  if (sc.specIds.length) conds.push(and(eq(schema.libraryItems.scopeType, "specialization"), inArray(schema.libraryItems.scopeId, sc.specIds))!);
  if (sc.groupIds.length) conds.push(and(eq(schema.libraryItems.scopeType, "group"), inArray(schema.libraryItems.scopeId, sc.groupIds))!);
  let items = await db.select().from(schema.libraryItems).where(or(...conds)).orderBy(desc(schema.libraryItems.createdAt));
  if (q) items = items.filter((i) => (i.title + " " + (i.description ?? "")).includes(q));
  return (
    <div>
      <PageHeader title="مكتبتي" subtitle="مصادر ومواد تعليمية مختارة لمجتمعك ومجموعات اهتمامك" />
      <form className="mb-5"><input name="q" defaultValue={q} className="input max-w-md" placeholder="ابحث في المكتبة..." /></form>
      {items.length === 0 ? <Empty title="لا توجد مواد بعد" icon="LibraryBig" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map((i) => { const I = ICON[i.type] ?? Link2; return (
          <a key={i.id} href={i.url} target="_blank" rel="noopener noreferrer" className="card card-hover flex gap-4 p-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15"><I className="size-5" /></span>
            <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h3 className="truncate font-semibold">{i.title}</h3><ExternalLink className="size-3.5 text-muted" /></div>
              <p className="mt-1 line-clamp-2 text-sm text-muted">{i.description}</p><Badge tone="slate" className="mt-2">{TYPE[i.type]}</Badge></div>
          </a>); })}</div>
      )}
    </div>
  );
}
