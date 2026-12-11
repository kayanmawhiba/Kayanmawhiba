import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Badge, Card, Empty, PageHeader, Tabs, statusTone } from "@/components/ui";
import { ActionForm, Submit, ListEditor } from "@/components/client";
import { saveProject } from "@/app/actions/member";
import { myGroups, mySpecializations, pendingTasks } from "@/server/services/member";
import { POST_KIND, PROJECT_STATUS } from "@/lib/labels";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "مشاركاتي" };
const PST: Record<string, string> = { published: "منشورة", pending: "بانتظار المراجعة", hidden: "مخفية" };

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "posts" } = await searchParams;
  const user = await requireUser();
  const [posts, projects, groups, specs, tasks] = await Promise.all([
    db.select().from(schema.posts).where(eq(schema.posts.authorId, user.id)).orderBy(desc(schema.posts.createdAt)).limit(50),
    db.select().from(schema.projects).where(eq(schema.projects.ownerId, user.id)).orderBy(desc(schema.projects.updatedAt)),
    myGroups(user.id), mySpecializations(user.id), pendingTasks(user.id),
  ]);
  const subs = await db.select({ s: schema.assignmentSubmissions, c: schema.eventComponents }).from(schema.assignmentSubmissions)
    .innerJoin(schema.eventComponents, eq(schema.eventComponents.id, schema.assignmentSubmissions.componentId)).where(eq(schema.assignmentSubmissions.userId, user.id));
  return (
    <div>
      <PageHeader title="مشاركاتي" subtitle="منشوراتك ومشروعاتك وتكليفاتك" />
      <Tabs active={tab} tabs={[{ key: "posts", label: "منشوراتي", href: "?tab=posts", count: posts.length }, { key: "projects", label: "مشروعاتي", href: "?tab=projects", count: projects.length }, { key: "tasks", label: "التكليفات", href: "?tab=tasks", count: tasks.length }]} />
      {tab === "posts" && (posts.length === 0 ? <Empty title="لم تنشر شيئاً بعد" hint="شارك في نقاشات مجتمعك ومجموعات اهتمامك وفرقك" icon="MessagesSquare" /> : (
        <div className="space-y-3">{posts.map((p) => (
          <div key={p.id} className="card p-4"><div className="flex flex-wrap items-center gap-2"><Badge tone="blue">{POST_KIND[p.kind]}</Badge><Badge tone={statusTone(p.status)}>{PST[p.status]}</Badge><span className="text-xs text-muted">{fmtDateTime(p.createdAt)}</span></div>
            <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm">{p.content}</p></div>))}</div>
      ))}
      {tab === "projects" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="إضافة مشروع" className="lg:order-2">
            <ActionForm action={saveProject} resetOnSuccess className="space-y-3">
              <input name="title" required className="input" placeholder="عنوان المشروع" />
              <textarea name="description" rows={3} className="input" placeholder="وصف المشروع وفكرته" />
              <select name="status" className="input">{Object.entries(PROJECT_STATUS).filter(([k]) => k !== "approved").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <select name="specializationId" className="input"><option value="">مجموعة الاهتمام (اختياري)</option>{specs.filter((s) => s.m.status === "active").map(({ s }) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <select name="groupId" className="input"><option value="">المجموعة (اختياري)</option>{groups.filter((g) => g.gm.status === "active").map(({ g }) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="share" className="accent-brand-600" />اعرضه في نقاش المجموعة</label>
              <div><span className="label">روابط</span><ListEditor name="links" initial={[]} fields={[{ key: "title", label: "العنوان" }, { key: "url", label: "https://", type: "url" }]} /></div>
              <Submit className="btn-primary w-full">حفظ المشروع</Submit>
            </ActionForm>
          </Card>
          <div className="space-y-4 lg:col-span-2">{projects.length === 0 ? <Empty title="لا توجد مشروعات" icon="Rocket" /> : projects.map((p) => (
            <Card key={p.id} title={p.title} actions={<Badge tone={statusTone(p.status)}>{PROJECT_STATUS[p.status]}</Badge>}>
              <p className="whitespace-pre-line text-sm text-muted">{p.description}</p>
              {p.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="mt-1 block text-sm text-brand-600">{l.title || l.url}</a>)}
            </Card>))}</div>
        </div>
      )}
      {tab === "tasks" && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="مطلوب تسليمها">{tasks.length === 0 ? <p className="text-sm text-muted">لا توجد تكليفات معلقة</p> : <ul className="space-y-2">{tasks.map((t) => <li key={t.component_id}><Link href={`/app/events/${t.event_id}#c-${t.component_id}`} className="block rounded-xl border border-line p-3 hover:bg-surface-2"><div className="font-medium">{t.title}</div><div className="text-xs text-muted">{t.event_title}</div></Link></li>)}</ul>}</Card>
          <Card title="تم تسليمها">{subs.length === 0 ? <p className="text-sm text-muted">لا توجد تسليمات</p> : <ul className="space-y-2">{subs.map(({ s, c }) => <li key={s.id} className="rounded-xl border border-line p-3"><div className="font-medium">{c.title}</div><div className="text-xs text-muted">{fmtDateTime(s.createdAt)} {s.grade != null && `· الدرجة ${s.grade}`}</div>{s.feedback && <p className="mt-1 text-sm">{s.feedback}</p>}</li>)}</ul>}</Card>
        </div>
      )}
    </div>
  );
}
