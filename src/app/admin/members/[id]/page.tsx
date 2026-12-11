import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Avatar, Badge, Card, Field, KV, PageHeader, Stat, Tabs, statusTone, TableWrap } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { classifyMemberAction, setUserStatus, adminUpdateProfile, resetUserPassword, linkGuardianAccount, adjustPoints, awardBadge, grantRole, revokeRole } from "@/app/actions/admin/people";
import { setMembership } from "@/app/actions/admin/structure";
import { totalPoints, levelInfo } from "@/server/services/gamification";
import { membershipHistory } from "@/server/services/structure";
import { ageFrom, fmtDate, fmtDateTime } from "@/lib/utils";
import { CHANGE_ACTION, CLASSIFICATION, ATTEND_STATUS, GENDER, MEMBERSHIP_STATUS, REG_STATUS, SCOPE, USER_STATUS } from "@/lib/labels";

export default async function MemberDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab = "profile" } = await searchParams;
  const { access } = await requirePermission("members.view");
  const [row] = await db.select({ u: schema.users, p: schema.memberProfiles }).from(schema.users).leftJoin(schema.memberProfiles, eq(schema.memberProfiles.userId, schema.users.id)).where(eq(schema.users.id, id));
  if (!row) notFound();
  const { u, p } = row;
  const mems = await db.select({ m: schema.memberships, c: schema.clubs }).from(schema.memberships).innerJoin(schema.clubs, eq(schema.clubs.id, schema.memberships.clubId)).where(eq(schema.memberships.userId, id));
  const scope = access.scope("members.view");
  if (!scope.all && !mems.some((m) => scope.clubIds.has(m.c.id))) notFound();
  const platform = access.isPlatform("members.manage");
  const [specs, roles, allRoles, clubs, guardians, regs, att, badges, allBadges, points, apps, allSpecs, allGroups] = await Promise.all([
    db.select({ sm: schema.specializationMembers, name: schema.specializations.name }).from(schema.specializationMembers).innerJoin(schema.specializations, eq(schema.specializations.id, schema.specializationMembers.specializationId)).where(eq(schema.specializationMembers.userId, id)),
    db.select({ ur: schema.userRoles, r: schema.roles }).from(schema.userRoles).innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId)).where(eq(schema.userRoles.userId, id)),
    db.select().from(schema.roles).orderBy(asc(schema.roles.name)),
    db.select().from(schema.clubs).orderBy(asc(schema.clubs.sortOrder)),
    db.select().from(schema.guardians).where(eq(schema.guardians.memberUserId, id)),
    db.select({ r: schema.registrations, title: schema.events.title }).from(schema.registrations).innerJoin(schema.events, eq(schema.events.id, schema.registrations.eventId)).where(eq(schema.registrations.userId, id)).orderBy(desc(schema.registrations.createdAt)).limit(30),
    db.select({ a: schema.attendance, title: schema.eventComponents.title }).from(schema.attendance).innerJoin(schema.eventComponents, eq(schema.eventComponents.id, schema.attendance.componentId)).where(eq(schema.attendance.userId, id)).orderBy(desc(schema.attendance.markedAt)).limit(30),
    db.select({ b: schema.badges }).from(schema.userBadges).innerJoin(schema.badges, eq(schema.badges.id, schema.userBadges.badgeId)).where(eq(schema.userBadges.userId, id)),
    db.select().from(schema.badges).where(eq(schema.badges.active, true)),
    totalPoints(id),
    db.select({ id: schema.membershipApplications.id }).from(schema.membershipApplications).where(eq(schema.membershipApplications.userId, id)),
    db.select({ id: schema.specializations.id, name: schema.specializations.name }).from(schema.specializations),
    db.select({ id: schema.groups.id, name: schema.groups.name }).from(schema.groups),
  ]);
  const [level, history] = await Promise.all([levelInfo(points), membershipHistory(id)]);
  const canClassify = access.isPlatform("members.classify");
  const tiered = clubs.filter((c) => c.tier && c.active);
  const scopeName = (t: string, sid: string | null) => !sid ? "" : t === "club" ? clubs.find((c) => c.id === sid)?.name : t === "specialization" ? allSpecs.find((s) => s.id === sid)?.name : t === "group" ? allGroups.find((g) => g.id === sid)?.name : "فعالية";
  const manageClubs = clubs.filter((c) => access.can("clubs.members", { clubId: c.id }));

  return (
    <div>
      <PageHeader back={{ href: "/admin/members", label: "الأعضاء" }} title={<span className="flex items-center gap-3"><Avatar name={u.fullName} src={u.avatarUrl} size={48} />{u.fullName}</span>}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge tone={statusTone(u.status)}>{USER_STATUS[u.status]}</Badge><span dir="ltr">{u.email}</span>· انضم {fmtDate(u.createdAt)} · آخر دخول {fmtDateTime(u.lastLoginAt)}</span>}
        actions={apps[0] && <Link href={`/admin/applications/${apps[0].id}`} className="btn-outline">طلب العضوية</Link>} />
      {u.status === "suspended" && <div className="card mb-4 border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">الحساب معلّق: {u.suspendedReason}</div>}
      <Tabs active={tab} tabs={[{ key: "profile", label: "البيانات", href: "?tab=profile" }, { key: "memberships", label: "العضويات", href: "?tab=memberships", count: mems.length }, { key: "activity", label: "النشاط والتحفيز", href: "?tab=activity" }, { key: "roles", label: "الأدوار", href: "?tab=roles", count: roles.length }, { key: "guardian", label: "ولي الأمر", href: "?tab=guardian", count: guardians.length }]} />
      {tab === "profile" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="البيانات الشخصية" className="lg:col-span-2">
            {platform ? (
              <ActionForm action={adminUpdateProfile} className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="userId" value={u.id} />
                <Field label="الاسم"><input name="fullName" defaultValue={u.fullName} required className="input" /></Field>
                <Field label="البريد"><input name="email" defaultValue={u.email} required dir="ltr" className="input" /></Field>
                <Field label="الجوال"><input name="phone" defaultValue={u.phone ?? ""} dir="ltr" className="input" /></Field>
                <Field label="تاريخ الميلاد"><input type="date" name="birthDate" defaultValue={p?.birthDate ?? ""} className="input" /></Field>
                <Field label="الجنس"><select name="gender" defaultValue={p?.gender ?? ""} className="input"><option value="">—</option><option value="male">ذكر</option><option value="female">أنثى</option></select></Field>
                <Field label="المدينة"><input name="city" defaultValue={p?.city ?? ""} className="input" /></Field>
                <Field label="المرحلة / المؤهل"><input name="educationLevel" defaultValue={p?.educationLevel ?? ""} className="input" /></Field>
                <div className="sm:col-span-2"><Submit>حفظ</Submit></div>
              </ActionForm>
            ) : <KV items={[["العمر", ageFrom(p?.birthDate)?.toString() ?? null], ["الجنس", p?.gender ? GENDER[p.gender] : null], ["المدينة", p?.city], ["المؤهل", p?.educationLevel]]} />}
            <div className="mt-6 border-t border-line pt-4"><KV items={[["نبذة", p?.bio], ["المهارات", p?.skills], ["الهوايات", p?.hobbies], ["الخبرات", p?.experience], ["الأهداف", p?.goals]]} /></div>
          </Card>
          {platform && (
            <div className="space-y-6">
              <Card title="حالة الحساب">
                <ActionForm action={setUserStatus} className="space-y-2"><input type="hidden" name="userId" value={u.id} />
                  {u.status === "active" ? <><textarea name="reason" rows={2} className="input" placeholder="سبب التعليق" /><input type="hidden" name="status" value="suspended" /><Submit className="btn-danger w-full">تعليق الحساب</Submit></>
                    : <><input type="hidden" name="status" value="active" /><Submit className="btn-teal w-full">إعادة تفعيل الحساب</Submit></>}
                </ActionForm>
              </Card>
              <Card title="تعيين كلمة مرور جديدة"><ActionForm action={resetUserPassword} resetOnSuccess className="space-y-2"><input type="hidden" name="userId" value={u.id} /><input name="password" type="text" required minLength={8} dir="ltr" className="input" placeholder="كلمة مرور مؤقتة" /><Submit className="btn-outline w-full">تعيين</Submit></ActionForm></Card>
            </div>
          )}
        </div>
      )}
      {tab === "memberships" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <TableWrap><table className="table"><thead><tr><th>المجتمع</th><th>الحالة</th><th>منذ</th><th>تغيير</th></tr></thead><tbody>
              {mems.map(({ m, c }) => <tr key={m.id}><td>{c.name}</td><td><Badge tone={statusTone(m.status)}>{MEMBERSHIP_STATUS[m.status]}</Badge></td><td className="text-xs">{fmtDate(m.joinedAt)}</td>
                <td>{access.can("clubs.members", { clubId: c.id }) && <ActionForm action={setMembership} inlineMsg className="flex gap-1"><input type="hidden" name="clubId" value={c.id} /><input type="hidden" name="userId" value={u.id} /><input type="hidden" name="force" value="1" />
                  <select name="status" defaultValue={m.status} className="input !w-auto !py-1 text-xs">{Object.entries(MEMBERSHIP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><Submit className="btn-outline btn-sm" pendingText="...">حفظ</Submit></ActionForm>}</td></tr>)}
            </tbody></table></TableWrap>
            <Card title="مجموعات الاهتمام">{specs.length === 0 ? <p className="text-sm text-muted">لا يوجد</p> : specs.map((s) => <div key={s.sm.id} className="flex justify-between py-1 text-sm"><span>{s.name}{s.sm.isPrimary && " ★ رئيسية"}</span><Badge tone={statusTone(s.sm.status)}>{MEMBERSHIP_STATUS[s.sm.status] ?? s.sm.status}</Badge></div>)}</Card>
            <Card title="سجل تغييرات العضوية">{history.length === 0 ? <p className="text-sm text-muted">لا توجد تغييرات موثقة</p> : (
              <ol className="space-y-3">{history.map((h) => (
                <li key={h.id} className="border-r-2 border-k-teal/40 pr-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone="blue">{CHANGE_ACTION[h.action] ?? h.action}</Badge><span className="text-xs text-muted">{fmtDateTime(h.created_at)} · {h.by ?? "النظام"}</span></div>
                  <p className="mt-1">{h.from_club || h.to_club ? <>{h.from_club ?? "—"} ← {h.to_club ?? "—"} · </> : null}{h.from_classification !== h.to_classification && <>التصنيف: {h.from_classification ? CLASSIFICATION[h.from_classification] : "—"} ← {h.to_classification ? CLASSIFICATION[h.to_classification] : "—"}</>}</p>
                  {h.reason && <p className="text-xs text-muted">السبب: {h.reason}</p>}
                </li>))}</ol>)}</Card>
          </div>
          <div className="space-y-6">
          <Card title="التصنيف والمجتمع">
            <KV items={[["نوع العضوية", p?.classification ? CLASSIFICATION[p.classification] : "غير مصنف"], ["المجتمع الأساسي", mems.filter((m) => m.m.status === "active" && m.c.tier).map((m) => m.c.name).join("، ") || "—"]]} />
            {canClassify ? (
              <ActionForm action={classifyMemberAction} className="mt-4 space-y-3" resetOnSuccess>
                <input type="hidden" name="userId" value={u.id} />
                <label className="block"><span className="label">التصنيف</span><select name="classification" defaultValue={p?.classification ?? "none"} className="input"><option value="none">غير مصنف</option>{Object.entries(CLASSIFICATION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="block"><span className="label">نقل إلى مجتمع</span><select name="toClubId" className="input"><option value="">— دون نقل —</option>{tiered.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label className="block"><span className="label">سبب القرار ومعايير القبول المستوفاة *</span><textarea name="reason" required minLength={5} rows={3} className="input" /></label>
                <Submit className="btn-primary w-full">توثيق القرار</Submit>
                <p className="text-xs text-muted">يُسجَّل القرار في سجل العضوية وسجل العمليات ويُشعَر العضو. الانتقال ينهي عضوية المجتمع السابق ومجموعات اهتمامه دون حذفها.</p>
              </ActionForm>
            ) : <p className="mt-3 text-xs text-muted">تغيير التصنيف يتطلب صلاحية «تصنيف العضو ونقله بين المجتمعات».</p>}
          </Card>
          {manageClubs.length > 0 && (
            <Card title="إضافة عضوية في مجتمع إضافي">
              <ActionForm action={setMembership} className="space-y-3"><input type="hidden" name="userId" value={u.id} />
                <select name="clubId" required className="input">{manageClubs.filter((c) => !c.tier).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <select name="status" className="input"><option value="active">نشطة</option><option value="pending">بانتظار الموافقة</option></select>
                <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" name="force" className="accent-brand-600" />تجاوز شرط الفئة المستهدفة</label>
                <Submit className="btn-primary w-full">إضافة</Submit></ActionForm>
            </Card>
          )}
          </div>
        </div>
      )}
      {tab === "activity" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3"><Stat label="النقاط" value={points} icon="Sparkles" tone="amber" /><Stat label="المستوى" value={level.current?.name ?? "—"} icon="TrendingUp" tone="teal" /><Stat label="الشارات" value={badges.length} icon="Award" tone="violet" /></div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="التسجيلات">{regs.length === 0 ? <p className="text-sm text-muted">لا يوجد</p> : regs.map((r) => <div key={r.r.id} className="flex justify-between py-1 text-sm"><Link href={`/admin/events/${r.r.eventId}`} className="hover:text-brand-600">{r.title}</Link><Badge tone={statusTone(r.r.status)}>{REG_STATUS[r.r.status]}</Badge></div>)}</Card>
            <Card title="الحضور">{att.length === 0 ? <p className="text-sm text-muted">لا يوجد</p> : att.map((a) => <div key={a.a.id} className="flex justify-between py-1 text-sm"><span>{a.title}</span><Badge tone={statusTone(a.a.status)}>{ATTEND_STATUS[a.a.status]}</Badge></div>)}</Card>
            {access.any("gamification.manage") && <>
              <Card title="تعديل النقاط يدوياً"><ActionForm action={adjustPoints} resetOnSuccess className="flex flex-wrap gap-2"><input type="hidden" name="userId" value={u.id} /><input name="points" type="number" required className="input w-28" placeholder="± نقاط" /><input name="reason" required className="input flex-1" placeholder="السبب" /><Submit className="btn-outline">تطبيق</Submit></ActionForm></Card>
              <Card title="منح شارة"><div className="mb-3 flex flex-wrap gap-1">{badges.map(({ b }) => <Badge key={b.id} color={b.color}>{b.name}</Badge>)}</div>
                <ActionForm action={awardBadge} className="flex gap-2"><input type="hidden" name="userId" value={u.id} /><select name="badgeId" className="input">{allBadges.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select><Submit className="btn-outline">منح</Submit></ActionForm></Card>
            </>}
          </div>
        </div>
      )}
      {tab === "roles" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <TableWrap><table className="table lg:col-span-2"><thead><tr><th>الدور</th><th>النطاق</th><th></th></tr></thead><tbody>
            {roles.map(({ ur, r }) => <tr key={ur.id}><td>{r.name}</td><td>{SCOPE[ur.scopeType]} {scopeName(ur.scopeType, ur.scopeId)}</td><td>{(access.isPlatform("roles.manage") || access.isPlatform("staff.manage")) && <ActionForm action={revokeRole} confirm="سحب هذا الدور؟"><input type="hidden" name="id" value={ur.id} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">سحب</Submit></ActionForm>}</td></tr>)}
          </tbody></table></TableWrap>
          {access.any("staff.manage") && (
            <Card title="إسناد دور">
              <ActionForm action={grantRole} className="space-y-3"><input type="hidden" name="userId" value={u.id} />
                <select name="roleId" required className="input">{allRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
                <select name="scopeType" className="input">{Object.entries(SCOPE).filter(([k]) => k !== "event").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <select name="scopeId" className="input"><option value="">— النطاق (للأدوار غير العامة) —</option>
                  <optgroup label="الأندية">{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
                  <optgroup label="المجالات">{allSpecs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
                  <optgroup label="المجموعات">{allGroups.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup></select>
                <p className="text-xs text-muted">اختر نوع النطاق ثم العنصر المطابق له (مثلاً: مدير النادي ← نادٍ ← اسم النادي).</p>
                <Submit className="btn-primary w-full">إسناد</Submit></ActionForm>
            </Card>
          )}
        </div>
      )}
      {tab === "guardian" && (guardians.length === 0 ? <Card><p className="text-sm text-muted">لا توجد بيانات ولي أمر</p></Card> : guardians.map((g) => (
        <Card key={g.id} title={g.fullName}>
          <KV items={[["الصلة", g.relation], ["الجوال", g.phone], ["البريد", g.email], ["الموافقة", g.consentGiven ? `مسجلة ${fmtDateTime(g.consentAt)}` : "غير مسجلة"], ["حساب المتابعة", g.guardianUserId ? "مرتبط" : "غير مرتبط"]]} />
          {platform && !g.guardianUserId && (
            <ActionForm action={linkGuardianAccount} className="mt-4 flex flex-wrap gap-2"><input type="hidden" name="guardianId" value={g.id} />
              <input name="email" type="email" required defaultValue={g.email ?? ""} dir="ltr" className="input flex-1" placeholder="بريد ولي الأمر" />
              <input name="password" className="input flex-1" dir="ltr" placeholder="كلمة مرور مؤقتة (إن لم يكن له حساب)" />
              <Submit className="btn-primary">ربط حساب ولي الأمر</Submit></ActionForm>
          )}
        </Card>)))}
    </div>
  );
}
