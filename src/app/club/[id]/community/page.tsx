import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import { requireClub } from "../guard";
import { clubGroups, clubPostCond, clubSpecs } from "@/server/services/club-workspace";
import { Avatar, Badge, Card, Empty, PageHeader } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { moderatePost, dismissReport, sendAnnouncement } from "@/app/actions/admin/config";
import { ageFrom, fmtDateTime } from "@/lib/utils";
import { POST_KIND } from "@/lib/labels";

export const metadata = { title: "المجتمع والإعلانات" };

type Post = { id: string; title: string | null; content: string; kind: string; created_at: string; author: string; avatar_url: string | null; birth_date: string | null; scope: string | null };

export default async function ClubCommunity({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { access, club } = await requireClub(id);
  const scopeName = sql`coalesce((select name from clubs where id=p.scope_id), (select name from specializations where id=p.scope_id), (select name from groups where id=p.scope_id))`;
  const sel = sql`p.id, p.title, p.content, p.kind, p.created_at, u.full_name author, u.avatar_url, mp.birth_date, ${scopeName} scope
    from posts p join users u on u.id=p.author_id left join member_profiles mp on mp.user_id=u.id`;
  const [pending, reports, announcements, recent, specs, groups] = await Promise.all([
    db.execute(sql`select ${sel} where p.status='pending' and ${clubPostCond(id)} order by p.created_at`).then((r) => r.rows as Post[]),
    db.execute(sql`select cr.id report_id, cr.reason, cr.created_at reported_at, ru.full_name reporter, ${sel}
      join content_reports cr on cr.entity_type='post' and cr.entity_id=p.id join users ru on ru.id=cr.reporter_id
      where cr.status='open' and ${clubPostCond(id)} order by cr.created_at`).then((r) => r.rows as (Post & { report_id: string; reason: string | null; reporter: string; reported_at: string })[]),
    db.execute(sql`select ${sel} where p.kind='announcement' and p.status='published' and ${clubPostCond(id)} order by p.created_at desc limit 5`).then((r) => r.rows as Post[]),
    db.execute(sql`select ${sel} where p.kind<>'announcement' and p.status='published' and ${clubPostCond(id)} order by p.created_at desc limit 6`).then((r) => r.rows as Post[]),
    clubSpecs(id), clubGroups(id),
  ]);
  const canModerate = access.can("moderation.manage", { clubId: id });
  const canAnnounce = access.can("announcements.manage", { clubId: id });

  const postBody = (p: Post) => (
    <div className="flex gap-3">
      <Avatar name={p.author} src={p.avatar_url} size={36} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className="font-medium">{p.author}</span>
          {p.birth_date && (ageFrom(p.birth_date) ?? 99) < 18 && <Badge tone="violet">قاصر</Badge>}
          <Badge tone="slate">{POST_KIND[p.kind]}</Badge>
          <span className="text-xs text-muted">{p.scope} · {fmtDateTime(p.created_at)}</span>
        </div>
        {p.title && <div className="mt-1 font-semibold">{p.title}</div>}
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{p.content}</p>
      </div>
    </div>
  );
  const mod = (postId: string, status: "published" | "hidden", label: string, cls: string) => (
    <ActionForm action={moderatePost} inlineMsg={false}><input type="hidden" name="postId" value={postId} /><input type="hidden" name="status" value={status} /><Submit className={cls} pendingText="...">{label}</Submit></ActionForm>
  );

  return (
    <div>
      <PageHeader title="المجتمع والإعلانات" subtitle={`الإشراف على النقاشات والتواصل مع أعضاء ${club.name}`} />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card title={<span className="flex items-center gap-2">بانتظار المراجعة {pending.length > 0 && <Badge tone="amber">{pending.length}</Badge>}</span>}>
            {pending.length === 0 ? <Empty title="لا توجد مشاركات بانتظار المراجعة" icon="MessageSquareDashed" /> : (
              <ul className="space-y-4">
                {pending.map((p) => (
                  <li key={p.id} className="rounded-xl border border-line p-4">
                    {postBody(p)}
                    {canModerate && <div className="mt-3 flex gap-2 border-t border-line pt-3">{mod(p.id, "published", "نشر", "btn-teal btn-sm")}{mod(p.id, "hidden", "عدم النشر", "btn-ghost btn-sm text-red-600")}</div>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={<span className="flex items-center gap-2">البلاغات المفتوحة {reports.length > 0 && <Badge tone="red">{reports.length}</Badge>}</span>}>
            {reports.length === 0 ? <Empty title="لا توجد بلاغات" icon="Flag" /> : (
              <ul className="space-y-4">
                {reports.map((r) => (
                  <li key={r.report_id} className="rounded-xl border border-red-200 p-4 dark:border-red-500/30">
                    <p className="mb-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200">بلاغ من {r.reporter}: «{r.reason ?? "بدون سبب"}»</p>
                    {postBody(r)}
                    {canModerate && <div className="mt-3 flex gap-2 border-t border-line pt-3">
                      {mod(r.id, "hidden", "إخفاء المشاركة", "btn-danger btn-sm")}
                      <ActionForm action={dismissReport} inlineMsg={false}><input type="hidden" name="id" value={r.report_id} /><Submit className="btn-outline btn-sm" pendingText="...">البلاغ غير صحيح</Submit></ActionForm>
                    </div>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="أحدث النقاشات في النادي">
            {recent.length === 0 ? <Empty title="لا نقاشات بعد" icon="MessagesSquare" /> : (
              <ul className="divide-y divide-line">{recent.map((p) => <li key={p.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">{postBody(p)}</div>
                {canModerate && mod(p.id, "hidden", "إخفاء", "btn-ghost btn-sm text-red-600")}
              </li>)}</ul>
            )}
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          {canAnnounce && (
            <div id="announce">
              <Card title="إعلان جديد">
                <ActionForm action={sendAnnouncement} resetOnSuccess className="space-y-3">
                  <input type="hidden" name="post" value="on" />
                  <label className="block"><span className="label">الموجّه إلى</span>
                    <select name="scope" className="input" defaultValue={`club:${id}`}>
                      <option value={`club:${id}`}>كل أعضاء {club.name}</option>
                      {specs.length > 0 && <optgroup label="مجموعة اهتمام">{specs.map((s) => <option key={s.id} value={`specialization:${s.id}`}>{s.name}</option>)}</optgroup>}
                      {groups.length > 0 && <optgroup label="مجموعة">{groups.map((g) => <option key={g.id} value={`group:${g.id}`}>{g.name}</option>)}</optgroup>}
                    </select>
                  </label>
                  <label className="block"><span className="label">العنوان</span><input name="title" required className="input" /></label>
                  <label className="block"><span className="label">النص</span><textarea name="content" required rows={4} className="input" /></label>
                  <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-2"><input type="checkbox" name="notify" defaultChecked />إرسال إشعار للأعضاء</label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="pinned" />تثبيت</label>
                  </div>
                  <Submit className="btn-primary w-full">نشر الإعلان</Submit>
                </ActionForm>
              </Card>
            </div>
          )}
          <Card title="آخر الإعلانات">
            {announcements.length === 0 ? <Empty title="لم تُنشر إعلانات بعد" icon="Megaphone" /> : (
              <ul className="space-y-3">{announcements.map((a) => (
                <li key={a.id} className="rounded-xl bg-surface-2 p-3">
                  <div className="font-semibold">{a.title}</div>
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted">{a.content}</p>
                  <div className="mt-1 text-[11px] text-muted">{a.scope} · {fmtDateTime(a.created_at)} · {a.author}</div>
                </li>
              ))}</ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
