import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { Heart, MessageCircle, Flag, Trash2, Pin, Paperclip, Megaphone, HelpCircle, Rocket } from "lucide-react";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Empty } from "./ui";
import { ActionForm, Submit } from "./client";
import { createPost, addComment, toggleReaction, reportContent, deleteOwnPost } from "@/app/actions/member";
import { fmtDateTime } from "@/lib/utils";
import { POST_KIND } from "@/lib/labels";
import type { Access } from "@/server/rbac";
import { isModerator, postPolicy, type ScopeType } from "@/server/services/community";

const KIND_ICON = { announcement: Megaphone, question: HelpCircle, project: Rocket } as Record<string, typeof Megaphone>;

export async function Feed({ access, scopeType, scopeId, kinds, title = "النقاشات", composer = true }: {
  access: Access; scopeType: ScopeType; scopeId: string | null; kinds?: string[]; title?: string; composer?: boolean;
}) {
  const where = and(eq(schema.posts.scopeType, scopeType), scopeId ? eq(schema.posts.scopeId, scopeId) : sql`${schema.posts.scopeId} is null`,
    eq(schema.posts.status, "published"), kinds ? inArray(schema.posts.kind, kinds) : undefined);
  const posts = await db.select({ p: schema.posts, name: schema.users.fullName, avatar: schema.users.avatarUrl }).from(schema.posts)
    .innerJoin(schema.users, eq(schema.users.id, schema.posts.authorId)).where(where)
    .orderBy(desc(schema.posts.pinned), desc(schema.posts.createdAt)).limit(30);
  const ids = posts.map((x) => x.p.id);
  const [comments, reacts] = ids.length ? await Promise.all([
    db.select({ c: schema.comments, name: schema.users.fullName, avatar: schema.users.avatarUrl }).from(schema.comments)
      .innerJoin(schema.users, eq(schema.users.id, schema.comments.authorId)).where(and(inArray(schema.comments.postId, ids), eq(schema.comments.status, "published"))).orderBy(schema.comments.createdAt),
    db.select({ postId: schema.reactions.postId, userId: schema.reactions.userId }).from(schema.reactions).where(inArray(schema.reactions.postId, ids)),
  ]) : [[], []];
  const mod = await isModerator(access, scopeType, scopeId);
  const canPost = composer && (await postPolicy(access, scopeType, scopeId, "post")).ok;
  const canAnnounce = composer && (await postPolicy(access, scopeType, scopeId, "announcement")).ok;

  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {(canPost || canAnnounce) && (
        <ActionForm action={createPost} resetOnSuccess className="card space-y-3 p-4">
          <input type="hidden" name="scopeType" value={scopeType} /><input type="hidden" name="scopeId" value={scopeId ?? ""} />
          <textarea name="content" required rows={3} maxLength={5000} className="input resize-none" placeholder="شارك فكرة، اطرح سؤالاً، أو اعرض مشروعك..." />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select name="kind" className="input !w-auto !py-1.5 text-xs" defaultValue="post">
                {canPost && <><option value="post">مشاركة</option><option value="question">سؤال</option><option value="project">عرض مشروع</option></>}
                {canAnnounce && <option value="announcement">إعلان</option>}
              </select>
              <label className="btn-ghost btn-sm cursor-pointer"><Paperclip className="size-4" />مرفقات<input type="file" name="files" multiple className="sr-only" accept="image/*,.pdf,.docx,.pptx" /></label>
              {canAnnounce && <label className="flex items-center gap-1 text-xs text-muted"><input type="checkbox" name="pinned" className="accent-brand-600" />تثبيت</label>}
            </div>
            <Submit className="btn-primary btn-sm" pendingText="جارٍ النشر...">نشر</Submit>
          </div>
        </ActionForm>
      )}
      {posts.length === 0 && <Empty title="لا توجد مشاركات بعد" hint="كن أول من يبدأ النقاش" icon="MessagesSquare" />}
      {posts.map(({ p, name, avatar }) => {
        const pc = comments.filter((c) => c.c.postId === p.id);
        const likes = reacts.filter((r) => r.postId === p.id);
        const liked = likes.some((r) => r.userId === access.userId);
        const KI = KIND_ICON[p.kind];
        return (
          <article key={p.id} className={`card p-4 ${p.kind === "announcement" ? "border-accent/50 bg-amber-50/40 dark:bg-amber-500/5" : ""}`}>
            <header className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={name} src={avatar} size={38} />
                <div><div className="text-sm font-semibold">{name}</div><div className="text-xs text-muted">{fmtDateTime(p.createdAt)}</div></div>
              </div>
              <div className="flex items-center gap-1.5">
                {p.pinned && <Pin className="size-4 text-accent" />}
                {p.kind !== "post" && <Badge tone={p.kind === "announcement" ? "amber" : p.kind === "question" ? "violet" : "teal"}>{KI && <KI className="size-3" />}{POST_KIND[p.kind]}</Badge>}
              </div>
            </header>
            {p.title && <h3 className="mt-3 font-semibold">{p.title}</h3>}
            <p className="mt-2 whitespace-pre-line text-[0.95rem] leading-7">{p.content}</p>
            {p.attachments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {p.attachments.map((a) => a.type.startsWith("image/")
                  ? <a key={a.url} href={a.url} target="_blank"><img src={a.url} alt={a.name} className="h-32 rounded-xl object-cover" /></a>
                  : <a key={a.url} href={a.url} className="chip bg-surface-2 text-ink"><Paperclip className="size-3" />{a.name}</a>)}
              </div>
            )}
            <div className="mt-3 flex items-center gap-1 border-t border-line pt-2">
              <ActionForm action={toggleReaction} inlineMsg={false}><input type="hidden" name="postId" value={p.id} />
                <button className={`btn-ghost btn-sm ${liked ? "text-rose-600" : ""}`}><Heart className={`size-4 ${liked ? "fill-current" : ""}`} />{likes.length || ""}</button></ActionForm>
              <span className="btn-ghost btn-sm pointer-events-none"><MessageCircle className="size-4" />{pc.length || ""}</span>
              <div className="ms-auto flex">
                {p.authorId !== access.userId && <ActionForm action={reportContent} inlineMsg confirm="هل تريد الإبلاغ عن هذه المشاركة للمشرفين؟"><input type="hidden" name="entityType" value="post" /><input type="hidden" name="entityId" value={p.id} /><button className="btn-ghost btn-sm text-muted" title="إبلاغ"><Flag className="size-4" /></button></ActionForm>}
                {(p.authorId === access.userId || mod) && <ActionForm action={deleteOwnPost} inlineMsg={false} confirm="حذف المشاركة نهائياً؟"><input type="hidden" name="postId" value={p.id} /><button className="btn-ghost btn-sm text-muted" title="حذف"><Trash2 className="size-4" /></button></ActionForm>}
              </div>
            </div>
            {pc.length > 0 && (
              <ul className="mt-2 space-y-2">
                {pc.map(({ c, name: cn_, avatar: ca }) => (
                  <li key={c.id} className="flex gap-2"><Avatar name={cn_} src={ca} size={28} />
                    <div className="rounded-xl bg-surface-2 px-3 py-2 text-sm"><span className="font-semibold">{cn_}</span><p className="whitespace-pre-line">{c.content}</p></div></li>
                ))}
              </ul>
            )}
            <ActionForm action={addComment} resetOnSuccess inlineMsg={false} className="mt-3 flex gap-2">
              <input type="hidden" name="postId" value={p.id} />
              <input name="content" required maxLength={2000} className="input !py-2" placeholder="اكتب تعليقاً..." />
              <Submit className="btn-outline btn-sm" pendingText="...">تعليق</Submit>
            </ActionForm>
          </article>
        );
      })}
    </section>
  );
}
