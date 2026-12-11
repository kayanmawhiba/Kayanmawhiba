import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { Crown, Download } from "lucide-react";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, Empty, PageHeader, Tabs, TableWrap, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { SpecForm } from "@/components/admin/spec-form";
import { setSpecMember, deleteSpecialization, setSpecStaff, reviewProject } from "@/app/actions/admin/structure";
import { saveLibraryItem, deleteLibraryItem } from "@/app/actions/admin/config";
import { staffCandidates } from "@/server/services/staff-users";
import { groupKpis, groupPlans, groupStaff } from "@/server/services/structure";
import { PlanBoard } from "@/components/member/plan";
import { ProgressBar, Stat } from "@/components/member/kayan";
import { PROJECT_STATUS, STAFF_ROLE, EVENT_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

const ST: Record<string, string> = { active: "عضو", pending: "بانتظار الموافقة", ended: "منسحب" };
export default async function SpecAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab = "overview" } = await searchParams;
  const { access, user } = await requirePermission("specializations.manage");
  const [spec] = await db.select().from(schema.specializations).where(eq(schema.specializations.id, id));
  const ctx = { specializationId: id, clubId: spec?.clubId };
  if (!spec || !access.can("specializations.manage", ctx)) notFound();
  const [community] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, spec.clubId));
  const [members, staff, kpis, plans] = await Promise.all([
    db.select({ m: schema.specializationMembers, u: schema.users }).from(schema.specializationMembers).innerJoin(schema.users, eq(schema.users.id, schema.specializationMembers.userId)).where(eq(schema.specializationMembers.specializationId, id)).orderBy(asc(schema.specializationMembers.status), asc(schema.users.fullName)),
    groupStaff(id), groupKpis(id), groupPlans(id, { includeHidden: true }),
  ]);
  const active = members.filter((x) => x.m.status === "active");
  const gIds = (await db.select({ id: schema.groupScopes.groupId }).from(schema.groupScopes).where(and(eq(schema.groupScopes.scopeType, "specialization"), eq(schema.groupScopes.scopeId, id)))).map((x) => x.id);
  const groups = gIds.length ? await db.select().from(schema.groups).where(inArray(schema.groups.id, gIds)) : [];
  const events = await db.select({ e: schema.events }).from(schema.events).where(sql`exists (select 1 from event_targets t where t.event_id = ${schema.events.id} and t.target_type = 'specialization' and t.target_id = ${id})`).orderBy(desc(schema.events.startAt));
  const projects = tab === "projects" ? await db.select({ p: schema.projects, owner: schema.users.fullName }).from(schema.projects).innerJoin(schema.users, eq(schema.users.id, schema.projects.ownerId)).where(eq(schema.projects.specializationId, id)).orderBy(desc(schema.projects.updatedAt)) : [];
  const library = tab === "resources" ? await db.select().from(schema.libraryItems).where(and(eq(schema.libraryItems.scopeType, "specialization"), eq(schema.libraryItems.scopeId, id))).orderBy(desc(schema.libraryItems.createdAt)) : [];
  const editData = tab === "settings" ? await Promise.all([db.select().from(schema.clubs).orderBy(asc(schema.clubs.sortOrder)), db.select().from(schema.interests).orderBy(asc(schema.interests.sortOrder)), db.select().from(schema.specializationInterests).where(eq(schema.specializationInterests.specializationId, id)), staffCandidates()]) : null;
  const candidates = tab === "team" ? await staffCandidates() : [];
  const communityLevel = access.can("specializations.manage", { clubId: spec.clubId });
  const canPlans = access.can("plans.manage", ctx), canProjects = access.can("projects.manage", ctx), canContent = access.can("content.manage", ctx);
  const memberOpts = [...staff.map((x) => ({ id: x.user_id, name: `${x.name} (${STAFF_ROLE[x.role] ?? x.role})` })), ...active.filter((x) => !staff.some((st) => st.user_id === x.u.id)).map((x) => ({ id: x.u.id, name: x.u.fullName }))];

  return (
    <div>
      <PageHeader back={{ href: "/admin/specializations", label: "مجموعات الاهتمام" }} title={spec.name} subtitle={`${community?.name ?? ""}${spec.active ? "" : " · موقوفة"}`}
        actions={<><Link href={`/app/specializations/${id}`} className="btn-outline">صفحة المجموعة</Link>{access.isPlatform("reports.view") && <a href={`/api/v1/reports/members?spec=${id}`} className="btn-outline"><Download className="size-4" />تقرير CSV</a>}</>} />
      <Tabs active={tab} tabs={[
        { key: "overview", label: "المؤشرات", href: "?tab=overview" }, { key: "members", label: "الأعضاء والطلبات", href: "?tab=members", count: members.filter((x) => x.m.status !== "ended").length },
        { key: "team", label: "فريق الإشراف", href: "?tab=team", count: staff.length }, { key: "plan", label: "الخطة", href: "?tab=plan", count: plans.length },
        { key: "events", label: "الفعاليات", href: "?tab=events", count: events.length }, { key: "projects", label: "المشروعات", href: "?tab=projects", count: kpis.projects },
        { key: "resources", label: "الموارد", href: "?tab=resources" }, { key: "teams", label: "الفرق", href: "?tab=teams", count: groups.length }, { key: "settings", label: "الإعدادات", href: "?tab=settings" },
      ]} />

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="عضو نشط" value={kpis.members} icon="UsersRound" />
            <Stat label="طلب انضمام معلّق" value={kpis.pending} icon="UserPlus" color="text-k-orange" />
            <Stat label="نسبة الحضور" value={kpis.attendance == null ? "—" : `${kpis.attendance}%`} icon="UserCheck" color="text-k-teal" />
            <Stat label="مشروعات (معتمدة)" value={`${kpis.projects} (${kpis.projects_done})`} icon="Rocket" color="text-k-violet" />
            <Stat label="فعاليات" value={kpis.events} icon="CalendarDays" />
            <Stat label="منشورات آخر 30 يوماً" value={kpis.posts30} icon="MessagesSquare" color="text-k-blue" />
            <Stat label="أعضاء جعلوها رئيسية" value={active.filter((x) => x.m.isPrimary).length} icon="Crown" color="text-k-orange" />
            <Stat label="بنود خطة مكتملة" value={plans.reduce((a, p) => a + p.done, 0) + "/" + plans.reduce((a, p) => a + p.total, 0)} icon="ListChecks" color="text-k-teal" />
          </div>
          {plans.map((p) => (
            <Card key={p.plan.id} title={`تقدم «${p.plan.title}»: ${p.progress}%`}>
              <ul className="space-y-3">{p.items.map((x) => <li key={x.id}><div className="mb-1 flex justify-between text-sm"><span><b>{x.title}</b>{x.kpi && <span className="text-muted"> · {x.kpi}</span>}</span><span className="tabular-nums">{x.progress}%</span></div><ProgressBar value={x.progress} color={spec.color} label={x.title} /></li>)}</ul>
            </Card>
          ))}
        </div>
      )}

      {tab === "members" && (
        <div className="grid gap-6 lg:grid-cols-4">
          <div className="lg:col-span-3">{members.length === 0 ? <Empty title="لا يوجد أعضاء" icon="Users" /> : (
            <TableWrap><table className="table"><thead><tr><th>العضو</th><th>منذ</th><th>الحالة</th><th></th></tr></thead><tbody>
              {members.map(({ m, u }) => <tr key={m.id}><td><Link href={`/admin/members/${u.id}`} className="flex items-center gap-2 text-brand-600"><Avatar name={u.fullName} src={u.avatarUrl} size={28} />{u.fullName}{m.isPrimary && <Crown className="size-3.5 text-k-orange" aria-label="مجموعته الرئيسية" />}</Link></td><td className="text-xs">{fmtDate(m.joinedAt)}</td><td><Badge tone={statusTone(m.status)}>{ST[m.status]}</Badge></td>
                <td><div className="flex gap-1">{m.status !== "active" && <ActionForm action={setSpecMember} inlineMsg><input type="hidden" name="specializationId" value={id} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="active" /><Submit className="btn-teal btn-sm" pendingText="...">{m.status === "pending" ? "قبول" : "إعادة"}</Submit></ActionForm>}
                  {m.status !== "ended" && <ActionForm action={setSpecMember} inlineMsg={false} confirm={m.status === "pending" ? "الاعتذار عن الطلب؟" : "إنهاء عضوية المجموعة؟ لن يتغير مجتمع العضو."}><input type="hidden" name="specializationId" value={id} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="status" value="ended" /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">{m.status === "pending" ? "اعتذار" : "إزالة"}</Submit></ActionForm>}</div></td></tr>)}
            </tbody></table></TableWrap>)}</div>
          <Card title="إضافة عضو"><ActionForm action={setSpecMember} resetOnSuccess className="space-y-2"><input type="hidden" name="specializationId" value={id} /><input type="hidden" name="status" value="active" /><input name="email" type="email" required dir="ltr" className="input" placeholder="بريد العضو" /><Submit className="btn-primary w-full">إضافة</Submit></ActionForm><p className="mt-2 text-xs text-muted">يجب أن يكون العضو منتمياً إلى {community?.name}.</p></Card>
        </div>
      )}

      {tab === "team" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <TableWrap><table className="table"><thead><tr><th>الاسم</th><th>الدور</th><th></th></tr></thead><tbody>
              {staff.map((x) => <tr key={x.user_id + x.role}><td className="flex items-center gap-2"><Avatar name={x.name} src={x.avatar} size={28} />{x.name}</td><td><Badge tone={x.role === "supervisor" ? "teal" : "slate"}>{STAFF_ROLE[x.role] ?? x.role}</Badge></td>
                <td>{x.role === "supervisor" ? <span className="text-xs text-muted">يُغيَّر من الإعدادات</span> : <ActionForm action={setSpecStaff} inlineMsg={false} confirm="إزالة من فريق الإشراف؟"><input type="hidden" name="specializationId" value={id} /><input type="hidden" name="remove" value={x.user_id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">إزالة</Submit></ActionForm>}</td></tr>)}
              {staff.length === 0 && <tr><td colSpan={3} className="text-center text-muted">لم يُعيَّن مشرف بعد</td></tr>}
            </tbody></table></TableWrap>
          </div>
          <Card title="إضافة إلى الفريق">
            <ActionForm action={setSpecStaff} resetOnSuccess className="space-y-3">
              <input type="hidden" name="specializationId" value={id} />
              <select name="userId" className="input" aria-label="المستخدم"><option value="">اختر من المشرفين والمدربين</option>{candidates.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}</select>
              <select name="role" className="input" aria-label="الدور"><option value="assistant">مشرف مساعد (يدير الخطة والفعاليات)</option><option value="mentor">مرشد</option><option value="coordinator">منسق</option></select>
              <Submit className="btn-primary w-full">إضافة</Submit>
            </ActionForm>
          </Card>
        </div>
      )}

      {tab === "plan" && (canPlans ? <PlanBoard plans={plans} canEdit meId={user.id} specializationId={id} members={memberOpts} events={events.map(({ e }) => ({ id: e.id, name: e.title }))} /> : <Empty title="لا تملك صلاحية إدارة الخطط" icon="Lock" />)}

      {tab === "events" && (
        <div className="space-y-4">
          <div className="flex gap-2"><Link href={`/admin/events/new?spec=${id}`} className="btn-primary">فعالية جديدة للمجموعة</Link></div>
          {events.length === 0 ? <Empty title="لا توجد فعاليات مرتبطة" icon="CalendarDays" /> : (
            <TableWrap><table className="table"><thead><tr><th>الفعالية</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>
              {events.map(({ e }) => <tr key={e.id}><td><Link className="text-brand-600" href={`/admin/events/${e.id}`}>{e.title}</Link></td><td className="text-xs">{e.startAt ? fmtDate(e.startAt) : "—"}</td><td><Badge tone={statusTone(e.status)}>{EVENT_STATUS[e.status]}</Badge></td></tr>)}
            </tbody></table></TableWrap>)}
        </div>
      )}

      {tab === "projects" && (projects.length === 0 ? <Empty title="لا توجد مشروعات" icon="Rocket" /> : (
        <TableWrap><table className="table"><thead><tr><th>المشروع</th><th>صاحبه</th><th>آخر تحديث</th><th>الحالة</th></tr></thead><tbody>
          {projects.map(({ p, owner }) => <tr key={p.id}><td><b>{p.title}</b><div className="line-clamp-1 text-xs text-muted">{p.description}</div></td><td>{owner}</td><td className="text-xs">{fmtDate(p.updatedAt)}</td>
            <td>{canProjects ? <ActionForm action={reviewProject} className="flex gap-1" inlineMsg={false}><input type="hidden" name="id" value={p.id} /><select name="status" defaultValue={p.status} className="input !h-8 !w-auto text-xs" aria-label="الحالة">{Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><Submit className="btn-outline btn-sm" pendingText="...">حفظ</Submit></ActionForm> : <Badge tone={statusTone(p.status)}>{PROJECT_STATUS[p.status]}</Badge>}</td></tr>)}
        </tbody></table></TableWrap>
      ))}

      {tab === "resources" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-2 lg:col-span-2">{library.length === 0 ? <Empty title="لا توجد موارد" icon="LibraryBig" /> : library.map((i) => (
            <div key={i.id} className="card flex items-center gap-3 p-3"><div className="min-w-0 flex-1"><a href={i.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-600">{i.title}</a><div className="truncate text-xs text-muted">{i.description}</div></div>
              {canContent && <ActionForm action={deleteLibraryItem} inlineMsg={false} confirm="حذف المورد؟"><input type="hidden" name="id" value={i.id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">حذف</Submit></ActionForm>}</div>))}</div>
          {canContent && <Card title="إضافة مورد"><ActionForm action={saveLibraryItem} resetOnSuccess className="space-y-2"><input type="hidden" name="scope" value={`specialization:${id}`} />
            <input name="title" required className="input" placeholder="العنوان" /><textarea name="description" rows={2} className="input" placeholder="وصف مختصر" />
            <select name="type" className="input"><option value="link">رابط</option><option value="video">فيديو</option><option value="article">مقال</option></select>
            <input name="url" dir="ltr" className="input" placeholder="https://" /><input type="file" name="file" className="input" aria-label="أو ارفع ملفاً" /><Submit className="btn-primary w-full">إضافة</Submit></ActionForm></Card>}
        </div>
      )}

      {tab === "teams" && (groups.length === 0 ? <Empty title="لا توجد فرق عمل" icon="UsersRound" action={<Link href={`/admin/groups/new?spec=${id}`} className="btn-primary">إنشاء فريق</Link>} /> :
        <div className="space-y-3"><Link href={`/admin/groups/new?spec=${id}`} className="btn-outline">فريق جديد</Link><div className="grid gap-4 md:grid-cols-3">{groups.map((g) => <Link key={g.id} href={`/admin/groups/${g.id}`} className="card card-hover p-4"><div className="font-semibold">{g.name}</div><p className="mt-1 line-clamp-2 text-sm text-muted">{g.description}</p></Link>)}</div></div>)}

      {tab === "settings" && editData && (
        <div className="max-w-4xl space-y-6">
          <SpecForm spec={spec} clubs={editData[0].filter((c) => access.can("specializations.manage", { clubId: c.id }) || c.id === spec.clubId)} interests={editData[1]} selected={editData[2].map((x) => x.interestId)} users={editData[3]} limited={!communityLevel} />
          {communityLevel && <Card title="منطقة الخطر"><p className="mb-3 text-sm text-muted">يُفضّل إيقاف المجموعة من الإعدادات بدلاً من حذفها حفاظاً على سجلها.</p><ActionForm action={deleteSpecialization} confirm="حذف المجموعة وكل عضوياتها وخططها؟"><input type="hidden" name="id" value={id} /><Submit className="btn-danger">حذف المجموعة</Submit></ActionForm></Card>}
        </div>
      )}
    </div>
  );
}
