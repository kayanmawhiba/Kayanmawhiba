import Link from "next/link";
import { Download, Search } from "lucide-react";
import { requireClub } from "../guard";
import { clubMembers, clubSpecs } from "@/server/services/club-workspace";
import { Avatar, Badge, Card, Empty, PageHeader, TableWrap, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { setMembership } from "@/app/actions/admin/structure";
import { ageFrom, fmtDate } from "@/lib/utils";
import { GENDER, MEMBERSHIP_STATUS } from "@/lib/labels";

export const metadata = { title: "أعضاء النادي" };

export default async function ClubMembers({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; status?: string; spec?: string; gender?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { access, club } = await requireClub(id);
  const status = sp.status ?? "active";
  const [members, specs] = await Promise.all([clubMembers(id, { ...sp, status: status === "all" ? undefined : status }), clubSpecs(id)]);
  const canManage = access.can("clubs.members", { clubId: id });
  const memberAdminLink = access.can("members.view", { clubId: id });
  const act = (userId: string, st: string, label: string, cls: string, confirm?: string) => (
    <ActionForm key={st} action={setMembership} inlineMsg={false} confirm={confirm}>
      <input type="hidden" name="clubId" value={id} /><input type="hidden" name="userId" value={userId} /><input type="hidden" name="status" value={st} />
      <Submit className={cls} pendingText="...">{label}</Submit>
    </ActionForm>
  );
  return (
    <div>
      <PageHeader title="الأعضاء" subtitle={`${members.length} عضو${status !== "all" ? ` · ${MEMBERSHIP_STATUS[status] ?? ""}` : ""} في ${club.name}`}
        actions={access.can("reports.view", { clubId: id }) ? <a href={`/api/v1/reports/members?club=${id}`} className="btn-outline"><Download className="size-4" />تصدير CSV</a> : undefined} />
      <form className="card mb-5 flex flex-wrap items-end gap-3 p-4">
        <label className="min-w-52 flex-1"><span className="label text-xs">بحث بالاسم أو البريد</span>
          <div className="relative"><Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><input name="q" defaultValue={sp.q} className="input pr-9" /></div></label>
        <label><span className="label text-xs">الحالة</span>
          <select name="status" defaultValue={status} className="input"><option value="all">الكل</option>{Object.entries(MEMBERSHIP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label><span className="label text-xs">المجال</span>
          <select name="spec" defaultValue={sp.spec ?? ""} className="input"><option value="">كل المجالات</option>{specs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {club.targetGender === "both" && <label><span className="label text-xs">الجنس</span>
          <select name="gender" defaultValue={sp.gender ?? ""} className="input"><option value="">الكل</option><option value="male">ذكور</option><option value="female">إناث</option></select></label>}
        <button className="btn-primary">تصفية</button>
        {(sp.q || sp.spec || sp.gender || sp.status) && <Link href="?" className="btn-ghost">مسح</Link>}
      </form>

      <div className="grid gap-6 xl:grid-cols-4">
        <div className="xl:col-span-3">
          {members.length === 0 ? <Empty title="لا يوجد أعضاء بهذه المعايير" icon="Users" /> : (
            <TableWrap>
              <table className="table">
                <thead><tr><th>العضو</th><th>العمر · المدينة</th><th>المجالات</th><th>النقاط</th><th>الحضور</th><th>آخر نشاط</th><th>الحالة</th>{canManage && <th>إجراء</th>}</tr></thead>
                <tbody>
                  {members.map((m) => {
                    const rate = m.marked ? Math.round((m.attended / m.marked) * 100) : null;
                    return (
                      <tr key={m.id}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <Avatar name={m.full_name} src={m.avatar_url} size={34} />
                            <div className="min-w-0">
                              {memberAdminLink ? <Link href={`/admin/members/${m.id}`} className="block truncate font-medium text-brand-600">{m.full_name}</Link> : <span className="block truncate font-medium">{m.full_name}</span>}
                              <span className="block truncate text-xs text-muted" dir="ltr">{m.email}</span>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-xs">{ageFrom(m.birth_date) ?? "—"} · {m.gender ? GENDER[m.gender] : "—"}<div className="text-muted">{m.city ?? ""}</div></td>
                        <td className="max-w-48 text-xs">{m.specs ?? <span className="text-muted">—</span>}</td>
                        <td className="font-semibold tabular-nums">{m.points}</td>
                        <td className="text-xs tabular-nums">{rate == null ? <span className="text-muted">—</span> : <Badge tone={rate >= 75 ? "green" : rate >= 50 ? "amber" : "red"}>{rate}%</Badge>}</td>
                        <td className="whitespace-nowrap text-xs text-muted">{m.last_active ? fmtDate(m.last_active) : "لا نشاط"}</td>
                        <td><Badge tone={statusTone(m.status)}>{MEMBERSHIP_STATUS[m.status]}</Badge></td>
                        {canManage && <td><div className="flex gap-1">
                          {m.status !== "active" && act(m.id, "active", "تفعيل", "btn-teal btn-sm")}
                          {m.status === "active" && act(m.id, "suspended", "تعليق", "btn-outline btn-sm", `تعليق عضوية ${m.full_name}؟`)}
                          {m.status !== "ended" && act(m.id, "ended", "إنهاء", "btn-ghost btn-sm text-red-600", `إنهاء عضوية ${m.full_name} في النادي؟`)}
                        </div></td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </div>
        {canManage && (
          <div id="add" className="space-y-4">
            <Card title="إضافة عضو للنادي">
              <ActionForm action={setMembership} resetOnSuccess className="space-y-2">
                <input type="hidden" name="clubId" value={id} /><input type="hidden" name="status" value="active" />
                <input name="email" type="email" required dir="ltr" className="input" placeholder="بريد العضو المسجل في المنصة" />
                <input name="notes" className="input" placeholder="ملاحظة (اختياري)" />
                <Submit className="btn-primary w-full">إضافة</Submit>
              </ActionForm>
              <p className="mt-3 text-xs text-muted">يجب أن يكون للعضو حساب في المنصة، وأن يطابق الجمهور المستهدف للنادي.</p>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
