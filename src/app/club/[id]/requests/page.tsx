import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import { requireClub } from "../guard";
import { clubEventCond } from "@/server/services/club-workspace";
import { Avatar, Badge, Empty, PageHeader, Tabs, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { setMembership, setSpecMember } from "@/app/actions/admin/structure";
import { changeApplication } from "@/app/actions/admin/people";
import { decideRegistrations } from "@/app/actions/admin/events";
import { ageFrom, fmtDate, fmtDateTime } from "@/lib/utils";
import { GENDER, MEMBERSHIP_STATUS, REG_STATUS } from "@/lib/labels";

export const metadata = { title: "طلبات النادي" };
const q = async <T,>(s: ReturnType<typeof sql>) => (await db.execute(s)).rows as T[];

export default async function ClubRequests({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { access, club } = await requireClub(id);
  const [join, apps, specs, regs, statuses] = await Promise.all([
    q<{ user_id: string; full_name: string; avatar_url: string | null; status: string; joined_at: string; notes: string | null; birth_date: string | null; gender: string | null; city: string | null }>(sql`
      select m.user_id, u.full_name, u.avatar_url, m.status, m.joined_at, m.notes, p.birth_date, p.gender, p.city
      from memberships m join users u on u.id=m.user_id left join member_profiles p on p.user_id=u.id
      where m.club_id=${id} and m.status in ('pending','waitlist') order by m.status, m.joined_at`),
    q<{ id: string; full_name: string; avatar_url: string | null; status_name: string; status_key: string; created_at: string; birth_date: string | null; gender: string | null; goals: string | null }>(sql`
      select a.id, u.full_name, u.avatar_url, st.name status_name, st.key status_key, a.created_at, p.birth_date, p.gender, p.goals
      from membership_applications a join application_statuses st on st.key=a.status_key join users u on u.id=a.user_id left join member_profiles p on p.user_id=u.id
      where st.outcome='pending' and (a.requested_club_id=${id} or a.target_club_id=${id}) order by a.created_at`),
    q<{ user_id: string; full_name: string; avatar_url: string | null; spec_id: string; spec: string; joined_at: string }>(sql`
      select sm.user_id, u.full_name, u.avatar_url, s.id spec_id, s.name spec, sm.joined_at
      from specialization_members sm join specializations s on s.id=sm.specialization_id join users u on u.id=sm.user_id
      where s.club_id=${id} and sm.status='pending' order by sm.joined_at`),
    q<{ reg_id: string; event_id: string; event: string; component: string | null; full_name: string; avatar_url: string | null; status: string; created_at: string; start_at: string | null }>(sql`
      select r.id reg_id, e.id event_id, e.title event, ec.title component, u.full_name, u.avatar_url, r.status, r.created_at, e.start_at
      from registrations r join events e on e.id=r.event_id join users u on u.id=r.user_id left join event_components ec on ec.id=r.component_id
      where r.status='pending' and e.status='published' and ${clubEventCond(id)} order by e.start_at, r.created_at`),
    q<{ key: string; name: string; outcome: string; default_club_id: string | null; default_kind: string | null }>(sql`select st.key, st.name, st.outcome, st.default_club_id, c.kind default_kind
      from application_statuses st left join clubs c on c.id=st.default_club_id where st.active order by st.sort_order`),
  ]);
  const sp = await searchParams;
  const tab = sp.tab ?? (join.length ? "join" : apps.length ? "apps" : specs.length ? "specs" : regs.length ? "events" : "join");
  const canReview = access.can("applications.review", { clubId: id });
  const canSpecs = access.can("specializations.manage", { clubId: id });
  // حالات القرار المتاحة لمدير النادي: القبول في هذا النادي، أو حالة معلّقة، أو الرفض
  const decisions = statuses.filter((s) => s.outcome !== "accept" || !s.default_club_id || s.default_club_id === id || (s.default_kind === club.kind && club.kind === "club"));
  const who = (r: { full_name: string; avatar_url: string | null; birth_date?: string | null; gender?: string | null }, extra?: React.ReactNode) => (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Avatar name={r.full_name} src={r.avatar_url} size={40} />
      <div className="min-w-0">
        <div className="truncate font-medium">{r.full_name}</div>
        <div className="text-xs text-muted">{[r.birth_date ? `${ageFrom(r.birth_date)} سنة` : null, r.gender ? GENDER[r.gender] : null].filter(Boolean).join(" · ")}{extra}</div>
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader title="الطلبات" subtitle={`كل ما ينتظر قرارك في ${club.name}`} />
      <Tabs active={tab} tabs={[
        { key: "join", label: "الانضمام للنادي", href: "?tab=join", count: join.length },
        { key: "apps", label: "طلبات العضوية", href: "?tab=apps", count: apps.length },
        { key: "specs", label: "الانضمام للمجالات", href: "?tab=specs", count: specs.length },
        { key: "events", label: "تسجيلات الفعاليات", href: "?tab=events", count: regs.length },
      ]} />

      {tab === "join" && (join.length === 0 ? <Empty title="لا توجد طلبات انضمام معلّقة" icon="UserPlus" /> : (
        <ul className="space-y-3">
          {join.map((r) => (
            <li key={r.user_id} className="card flex flex-wrap items-center gap-3 p-4">
              {who(r, <> · {r.city ?? "—"} · طلب في {fmtDate(r.joined_at)}</>)}
              <Badge tone={statusTone(r.status)}>{MEMBERSHIP_STATUS[r.status]}</Badge>
              <div className="flex gap-2">
                {[["active", "قبول", "btn-teal btn-sm"], ...(r.status !== "waitlist" ? [["waitlist", "قائمة الانتظار", "btn-outline btn-sm"]] : []), ["ended", "اعتذار", "btn-ghost btn-sm text-red-600"]].map(([st, label, cls]) => (
                  <ActionForm key={st} action={setMembership} inlineMsg={false} confirm={st === "ended" ? "الاعتذار عن قبول هذا الطلب؟" : undefined}>
                    <input type="hidden" name="clubId" value={id} /><input type="hidden" name="userId" value={r.user_id} /><input type="hidden" name="status" value={st} />
                    <Submit className={cls} pendingText="...">{label}</Submit>
                  </ActionForm>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ))}

      {tab === "apps" && (apps.length === 0 ? <Empty title="لا توجد طلبات عضوية موجهة لهذا النادي" hint="الطلبات العامة التي لم تحدد نادياً تراجعها إدارة المنصة" icon="ClipboardList" /> : (
        <ul className="space-y-3">
          {apps.map((a) => (
            <li key={a.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-3">
                {who(a, <> · قُدّم في {fmtDate(a.created_at)}</>)}
                <Badge tone="amber">{a.status_name}</Badge>
                <Link href={`/admin/applications/${a.id}`} className="btn-outline btn-sm">الملف الكامل</Link>
              </div>
              {a.goals && <p className="mt-3 rounded-lg bg-surface-2 p-3 text-sm text-muted">«{a.goals}»</p>}
              {canReview && (
                <ActionForm action={changeApplication} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="applicationId" value={a.id} /><input type="hidden" name="targetClubId" value={id} />
                  <label className="min-w-44"><span className="label text-xs">القرار</span>
                    <select name="toStatus" className="input" defaultValue="">{[<option key="" value="" disabled>اختر</option>, ...decisions.filter((s) => s.key !== a.status_key).map((s) => <option key={s.key} value={s.key}>{s.name}</option>)]}</select></label>
                  <label className="min-w-56 flex-1"><span className="label text-xs">السبب / ملاحظة (مطلوب عند الرفض)</span><input name="reason" className="input" /></label>
                  <Submit className="btn-primary">اعتماد القرار</Submit>
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
      ))}

      {tab === "specs" && (specs.length === 0 ? <Empty title="لا توجد طلبات انضمام للمجالات" icon="Shapes" /> : (
        <ul className="space-y-3">
          {specs.map((r) => (
            <li key={`${r.spec_id}-${r.user_id}`} className="card flex flex-wrap items-center gap-3 p-4">
              {who(r, <> · طلب في {fmtDate(r.joined_at)}</>)}
              <Badge tone="teal">{r.spec}</Badge>
              {canSpecs && <div className="flex gap-2">
                {[["active", "قبول", "btn-teal btn-sm"], ["ended", "اعتذار", "btn-ghost btn-sm text-red-600"]].map(([st, label, cls]) => (
                  <ActionForm key={st} action={setSpecMember} inlineMsg={false}>
                    <input type="hidden" name="specializationId" value={r.spec_id} /><input type="hidden" name="userId" value={r.user_id} /><input type="hidden" name="status" value={st} />
                    <Submit className={cls} pendingText="...">{label}</Submit>
                  </ActionForm>
                ))}
              </div>}
            </li>
          ))}
        </ul>
      ))}

      {tab === "events" && (regs.length === 0 ? <Empty title="لا توجد تسجيلات بانتظار الموافقة" icon="CalendarClock" /> : (
        <ul className="space-y-3">
          {regs.map((r) => (
            <li key={r.reg_id} className="card flex flex-wrap items-center gap-3 p-4">
              {who(r, <> · طلب في {fmtDate(r.created_at)}</>)}
              <div className="text-sm"><Link href={`/admin/events/${r.event_id}?tab=registrations`} className="font-medium text-brand-600">{r.event}</Link>
                <div className="text-xs text-muted">{r.component ? `${r.component} · ` : ""}{r.start_at ? fmtDateTime(r.start_at) : ""}</div></div>
              <Badge tone="amber">{REG_STATUS[r.status]}</Badge>
              <div className="flex gap-2">
                {[["confirmed", "قبول", "btn-teal btn-sm"], ["rejected", "اعتذار", "btn-ghost btn-sm text-red-600"]].map(([d, label, cls]) => (
                  <ActionForm key={d} action={decideRegistrations} inlineMsg={false}>
                    <input type="hidden" name="eventId" value={r.event_id} /><input type="hidden" name="regIds" value={r.reg_id} /><input type="hidden" name="decision" value={d} />
                    <Submit className={cls} pendingText="...">{label}</Submit>
                  </ActionForm>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
