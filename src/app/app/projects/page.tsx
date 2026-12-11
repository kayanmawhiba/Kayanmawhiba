import Link from "next/link";
import { eq } from "drizzle-orm";
import { FileUp, ListChecks, Plus, Rocket } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { Badge, statusTone } from "@/components/ui";
import { ActionForm, Submit, ListEditor } from "@/components/client";
import { saveProject } from "@/app/actions/member";
import { myGroups, pendingTasks } from "@/server/services/member";
import { myProjects, myPlanTasks, myInterestGroups } from "@/server/services/structure";
import { KEmpty, KSection } from "@/components/member/home";
import { KTabs } from "@/components/member/kayan";
import { PROJECT_STATUS } from "@/lib/labels";
import { fmtDate, fmtDateTime } from "@/lib/utils";

export const metadata = { title: "مشروعاتي" };

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ tab?: string; new?: string; group?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "active";
  const user = await requireUser();
  const [projects, teams, igroups, tasks, planTasks, subs] = await Promise.all([
    myProjects(user.id), myGroups(user.id), myInterestGroups(user.id), pendingTasks(user.id), myPlanTasks(user.id),
    db.select({ s: schema.assignmentSubmissions, c: schema.eventComponents }).from(schema.assignmentSubmissions)
      .innerJoin(schema.eventComponents, eq(schema.eventComponents.id, schema.assignmentSubmissions.componentId)).where(eq(schema.assignmentSubmissions.userId, user.id)),
  ]);
  const full = await db.select().from(schema.projects).where(eq(schema.projects.ownerId, user.id));
  const active = projects.filter((p) => p.status !== "approved"), done = projects.filter((p) => p.status === "approved");
  const list = tab === "done" ? done : active;

  const form = (
    <KSection title="مشروع جديد" icon="Plus" iconColor="text-k-orange">
      <ActionForm action={saveProject} resetOnSuccess className="space-y-3">
        <input name="title" required className="input" placeholder="عنوان المشروع" aria-label="عنوان المشروع" />
        <textarea name="description" rows={3} className="input" placeholder="فكرة المشروع وهدفه" aria-label="وصف المشروع" />
        <select name="status" className="input" aria-label="مرحلة المشروع">{Object.entries(PROJECT_STATUS).filter(([k]) => k !== "approved").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select name="specializationId" defaultValue={sp.group ?? ""} className="input" aria-label="مجموعة الاهتمام"><option value="">مجموعة الاهتمام (اختياري)</option>{igroups.filter((g) => g.status === "active").map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <select name="groupId" className="input" aria-label="الفريق"><option value="">الفريق (اختياري)</option>{teams.filter((g) => g.gm.status === "active").map(({ g }) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="share" className="accent-k-teal" />اعرضه في نقاش الفريق</label>
        <div><span className="label">روابط</span><ListEditor name="links" initial={[]} fields={[{ key: "title", label: "العنوان" }, { key: "url", label: "https://", type: "url" }]} /></div>
        <Submit className="btn w-full bg-k-orange text-k-navy hover:brightness-105">حفظ المشروع</Submit>
      </ActionForm>
    </KSection>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="flex items-center gap-3 text-3xl font-extrabold"><Rocket className="size-8 text-k-orange" />مشروعاتي</h1>
          <p className="mt-1 text-muted">مشروعاتك ومشاركاتك، والمهام المطلوبة منك في الفعاليات وخطط المجموعات.</p></div>
        <Link href="?tab=active&new=1" className="btn bg-k-orange text-k-navy hover:brightness-105"><Plus className="size-5" />مشروع جديد</Link>
      </header>
      <KTabs active={tab} tabs={[
        { key: "active", label: "النشطة", icon: "Rocket", count: active.length }, { key: "done", label: "المكتملة", icon: "BadgeCheck", count: done.length },
        { key: "tasks", label: "المهام المطلوبة", icon: "ListChecks", count: tasks.length + planTasks.length },
      ]} />
      {tab !== "tasks" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <div className="space-y-4">
            {list.length === 0 ? <KEmpty text={tab === "done" ? "لا مشروعات مكتملة بعد" : "لا مشروعات نشطة. ابدأ مشروعك الأول!"} icon="Rocket" /> : list.map((p) => {
              const f = full.find((x) => x.id === p.id);
              return (
                <article key={p.id} id={`p-${p.id}`} className="k-card scroll-mt-28 p-5 target:ring-2 target:ring-k-orange">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><h3 className="text-lg font-bold">{p.title}</h3><p className="text-xs text-muted">{p.group_name ? <Link className="text-k-blue" href={`/app/specializations/${p.group_id}`}>{p.group_name}</Link> : "مشروع شخصي"} · {p.members} مشارك · آخر تحديث {fmtDate(p.updated_at)}</p></div>
                    <Badge tone={statusTone(p.status)}>{PROJECT_STATUS[p.status]}</Badge>
                  </div>
                  {p.description && <p className="mt-2 whitespace-pre-line text-sm text-muted">{p.description}</p>}
                  {f?.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="mt-1 block text-sm text-k-blue">{l.title || l.url}</a>)}
                  {p.owner && f && p.status !== "approved" && (
                    <details className="mt-3 border-t border-line pt-3"><summary className="cursor-pointer text-sm font-semibold text-k-blue">تحديث المشروع</summary>
                      <ActionForm action={saveProject} className="mt-3 space-y-3">
                        <input type="hidden" name="id" value={p.id} /><input type="hidden" name="specializationId" value={f.specializationId ?? ""} /><input type="hidden" name="groupId" value={f.groupId ?? ""} />
                        <input name="title" defaultValue={f.title} required className="input" aria-label="العنوان" />
                        <textarea name="description" rows={3} defaultValue={f.description ?? ""} className="input" aria-label="الوصف" />
                        <select name="status" defaultValue={f.status} className="input" aria-label="المرحلة">{Object.entries(PROJECT_STATUS).filter(([k]) => k !== "approved").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <ListEditor name="links" initial={f.links} fields={[{ key: "title", label: "العنوان" }, { key: "url", label: "https://", type: "url" }]} />
                        <Submit>حفظ</Submit>
                      </ActionForm>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
          <div className={sp.new ? "order-first lg:order-none" : ""}>{form}</div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <KSection title="تكليفات مطلوب تسليمها" icon="FileUp" iconColor="text-k-orange">
            {tasks.length === 0 ? <KEmpty text="لا تكليفات معلقة" icon="FileUp" /> : <ul className="space-y-2">{tasks.map((t) => (
              <li key={t.component_id}><Link href={`/app/events/${t.event_id}#c-${t.component_id}`} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3 hover:bg-k-orange/5"><FileUp className="size-5 text-k-orange" /><span><b className="block text-sm">{t.title}</b><span className="text-xs text-muted">{t.event_title}</span></span></Link></li>))}</ul>}
          </KSection>
          <KSection title="بنود خطط المجموعات المسندة إليّ" icon="ListChecks" iconColor="text-k-teal">
            {planTasks.length === 0 ? <KEmpty text="لا بنود مسندة إليك" icon="ListChecks" /> : <ul className="space-y-2">{planTasks.map((t) => (
              <li key={t.id}><Link href={`/app/specializations/${t.group_id}?tab=plan#i-${t.id}`} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3 hover:bg-k-teal/5"><ListChecks className="size-5 text-k-teal" /><span><b className="block text-sm">{t.title}</b><span className="text-xs text-muted">{t.group_name} · {t.progress}%{t.end_date ? ` · حتى ${fmtDate(t.end_date)}` : ""}</span></span></Link></li>))}</ul>}
          </KSection>
          <KSection title="ما سلّمته" icon="BadgeCheck" className="md:col-span-2">
            {subs.length === 0 ? <p className="text-sm text-muted">لا توجد تسليمات بعد</p> : <ul className="grid gap-2 md:grid-cols-2">{subs.map(({ s, c }) => <li key={s.id} className="rounded-xl border border-line p-3"><b className="text-sm">{c.title}</b><div className="text-xs text-muted">{fmtDateTime(s.createdAt)}{s.grade != null && ` · الدرجة ${s.grade}`}</div>{s.feedback && <p className="mt-1 text-sm">{s.feedback}</p>}</li>)}</ul>}
          </KSection>
        </div>
      )}
    </div>
  );
}
