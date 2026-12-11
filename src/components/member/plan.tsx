/**
 * خطة مجموعة الاهتمام والتقويم.
 * العرض للجميع حسب الصلاحية، والتحرير للمشرف/الإدارة (canEdit)، وتحديث التقدم لمسؤول البند.
 */
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Flag, Pencil, Plus, Target, Trash2, UserRound } from "lucide-react";
import { ActionForm, Submit } from "../client";
import { DynIcon } from "../ui";
import { ProgressBar } from "./kayan";
import { savePlan, deletePlan, savePlanItem, deletePlanItem, updateMyPlanItem } from "@/app/actions/plans";
import type { PlanItem, CalendarEntry } from "@/server/services/structure";
import { PLAN_ITEM_KIND, PLAN_ITEM_STATUS, PLAN_STATUS } from "@/lib/labels";
import { cn, fmtDate } from "@/lib/utils";

type Plan = { id: string; title: string; goal: string | null; startDate: string | null; endDate: string | null; status: string; visibleToMembers: boolean };
type Opt = { id: string; name: string };
const KIND_ICON: Record<string, string> = { initiative: "Lightbulb", activity: "Zap", project: "Rocket", output: "PackageCheck", milestone: "Flag" };
const ST_CLS: Record<string, string> = {
  planned: "bg-surface-2 text-muted", in_progress: "bg-k-blue/10 text-k-blue", done: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", blocked: "bg-red-500/10 text-red-600",
};

export function PlanForm({ specializationId, plan }: { specializationId: string; plan?: Plan }) {
  return (
    <ActionForm action={savePlan} className="grid gap-3 sm:grid-cols-2" resetOnSuccess={!plan}>
      {plan ? <input type="hidden" name="id" value={plan.id} /> : <input type="hidden" name="specializationId" value={specializationId} />}
      <label className="sm:col-span-2"><span className="label">عنوان الخطة</span><input name="title" required defaultValue={plan?.title} className="input" placeholder="مثال: خطة الفصل الدراسي الأول" /></label>
      <label className="sm:col-span-2"><span className="label">الهدف العام</span><textarea name="goal" rows={2} defaultValue={plan?.goal ?? ""} className="input" /></label>
      <label><span className="label">تاريخ البداية</span><input type="date" name="startDate" defaultValue={plan?.startDate ?? ""} className="input" /></label>
      <label><span className="label">تاريخ النهاية</span><input type="date" name="endDate" defaultValue={plan?.endDate ?? ""} className="input" /></label>
      <label><span className="label">الحالة</span><select name="status" defaultValue={plan?.status ?? "draft"} className="input">{Object.entries(PLAN_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="visibleToMembers" defaultChecked={plan?.visibleToMembers ?? true} className="accent-k-teal" />تظهر لأعضاء المجموعة</label>
      <div className="sm:col-span-2"><Submit>{plan ? "حفظ الخطة" : "إنشاء الخطة"}</Submit></div>
    </ActionForm>
  );
}

function ItemForm({ planId, item, parents, members, events }: { planId: string; item?: PlanItem; parents: Opt[]; members: Opt[]; events: Opt[] }) {
  return (
    <ActionForm action={savePlanItem} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" resetOnSuccess={!item}>
      {item ? <input type="hidden" name="id" value={item.id} /> : <input type="hidden" name="planId" value={planId} />}
      <label className="sm:col-span-2"><span className="label">العنوان</span><input name="title" required defaultValue={item?.title} className="input" /></label>
      <label><span className="label">النوع</span><select name="kind" defaultValue={item?.kind ?? "activity"} className="input">{Object.entries(PLAN_ITEM_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="sm:col-span-2 lg:col-span-3"><span className="label">الوصف والمخرجات</span><textarea name="description" rows={2} defaultValue={item?.description ?? ""} className="input" /></label>
      <label><span className="label">يتبع</span><select name="parentId" defaultValue={item?.parentId ?? ""} className="input"><option value="">— بند رئيسي —</option>{parents.filter((p) => p.id !== item?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label><span className="label">المسؤول</span><select name="ownerUserId" defaultValue={item?.ownerUserId ?? ""} className="input"><option value="">—</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      <label><span className="label">مؤشر الإنجاز</span><input name="kpi" defaultValue={item?.kpi ?? ""} className="input" placeholder="مثال: 10 مشاركين" /></label>
      <label><span className="label">من</span><input type="date" name="startDate" defaultValue={item?.startDate ?? ""} className="input" /></label>
      <label><span className="label">إلى</span><input type="date" name="endDate" defaultValue={item?.endDate ?? ""} className="input" /></label>
      <label><span className="label">فعالية مرتبطة</span><select name="eventId" defaultValue={item?.eventId ?? ""} className="input"><option value="">—</option>{events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
      <label><span className="label">الحالة</span><select name="status" defaultValue={item?.status ?? "planned"} className="input">{Object.entries(PLAN_ITEM_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label><span className="label">نسبة التقدم %</span><input type="number" min={0} max={100} name="progress" defaultValue={item?.progress ?? 0} className="input" /></label>
      <label><span className="label">الترتيب</span><input type="number" name="sortOrder" defaultValue={item?.sortOrder ?? 0} className="input" /></label>
      <div className="sm:col-span-2 lg:col-span-3"><Submit>{item ? "حفظ البند" : "إضافة البند"}</Submit></div>
    </ActionForm>
  );
}

function ItemRow({ it, depth, canEdit, meId, parents, members, events }: { it: PlanItem; depth: number; canEdit: boolean; meId: string; parents: Opt[]; members: Opt[]; events: Opt[] }) {
  const mine = it.ownerUserId === meId;
  return (
    <li id={`i-${it.id}`} className={cn("scroll-mt-28", depth > 0 && "border-r-2 border-line pr-4")}>
      <div className={cn("rounded-2xl p-4 target:ring-2", depth === 0 ? "border border-line bg-surface" : "bg-surface-2/60")}>
        <div className="flex flex-wrap items-start gap-3">
          <span className={cn("k-icon size-10 shrink-0", it.kind === "initiative" ? "bg-k-violet/10 text-k-violet" : it.kind === "milestone" || it.kind === "output" ? "bg-k-orange/15 text-[#9A5B00]" : "bg-k-steel/10 text-k-steel")}><DynIcon name={KIND_ICON[it.kind]} className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-muted">{PLAN_ITEM_KIND[it.kind]}</span>
              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", ST_CLS[it.status])}>{PLAN_ITEM_STATUS[it.status]}</span>
            </div>
            <h4 className="mt-0.5 font-bold">{it.title}</h4>
            {it.description && <p className="mt-1 whitespace-pre-line text-sm text-muted">{it.description}</p>}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              {it.owner && <span className="flex items-center gap-1"><UserRound className="size-3.5" />{it.owner}</span>}
              {(it.startDate || it.endDate) && <span className="flex items-center gap-1"><CalendarDays className="size-3.5" />{it.startDate ? fmtDate(it.startDate) : "—"} ← {it.endDate ? fmtDate(it.endDate) : "—"}</span>}
              {it.kpi && <span className="flex items-center gap-1"><Target className="size-3.5" />{it.kpi}</span>}
              {it.eventId && <Link href={`/app/events/${it.eventId}`} className="flex items-center gap-1 font-semibold text-k-blue"><Flag className="size-3.5" />الفعالية المرتبطة</Link>}
            </div>
          </div>
          <div className="w-full sm:w-40">
            <div className="mb-1 flex justify-between text-xs"><span>التقدم</span><b className="tabular-nums">{it.progress}%</b></div>
            <ProgressBar value={it.progress} label={`تقدم ${it.title}`} color={it.status === "done" ? "#10B981" : it.status === "blocked" ? "#EF4444" : "#3F7592"} />
          </div>
        </div>
        {(mine || canEdit) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {mine && !canEdit && (
              <ActionForm action={updateMyPlanItem} className="flex flex-wrap items-center gap-2" inlineMsg={false}>
                <input type="hidden" name="id" value={it.id} />
                <select name="status" defaultValue={it.status} aria-label="الحالة" className="input !h-8 !w-auto text-xs">{Object.entries(PLAN_ITEM_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <input type="number" name="progress" min={0} max={100} defaultValue={it.progress} aria-label="نسبة التقدم" className="input !h-8 !w-20 text-xs" />
                <Submit className="btn-outline btn-sm" pendingText="...">تحديث تقدمي</Submit>
              </ActionForm>
            )}
            {canEdit && (
              <>
                <details className="w-full [&[open]>summary]:mb-3">
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-k-blue"><Pencil className="size-4" />تعديل البند</summary>
                  <ItemForm planId={it.planId} item={it} parents={parents} members={members} events={events} />
                </details>
                <ActionForm action={deletePlanItem} inlineMsg={false} confirm="حذف هذا البند وبنوده الفرعية؟"><input type="hidden" name="id" value={it.id} /><Submit className="btn btn-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10" pendingText="..."><Trash2 className="size-4" />حذف</Submit></ActionForm>
              </>
            )}
          </div>
        )}
      </div>
      {it.children.length > 0 && <ul className="mt-2 space-y-2 pr-3">{it.children.map((c) => <ItemRow key={c.id} it={c} depth={depth + 1} canEdit={canEdit} meId={meId} parents={parents} members={members} events={events} />)}</ul>}
    </li>
  );
}

export function PlanBoard({ plans, canEdit, meId, specializationId, members, events }: {
  plans: { plan: Plan; items: PlanItem[]; flat: PlanItem[]; progress: number; done: number; total: number }[];
  canEdit: boolean; meId: string; specializationId: string; members: Opt[]; events: Opt[];
}) {
  return (
    <div className="space-y-6">
      {plans.length === 0 && !canEdit && <p className="rounded-2xl border border-dashed border-line py-10 text-center text-sm text-muted">لم تُنشر خطة لهذه المجموعة بعد.</p>}
      {plans.map(({ plan, items, flat, progress, done, total }) => {
        const parents = flat.filter((x) => x.kind === "initiative" || !x.parentId).map((x) => ({ id: x.id, name: x.title }));
        return (
          <section key={plan.id} className="k-card overflow-hidden" aria-label={plan.title}>
            <header className="relative bg-gradient-to-l from-k-steel to-k-navy p-5 text-white">
              <div className="k-geo absolute inset-0 opacity-20" aria-hidden />
              <div className="relative flex flex-wrap items-start gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs"><span className="rounded-full bg-white/15 px-2 py-0.5 font-bold">{PLAN_STATUS[plan.status]}</span>
                    {!plan.visibleToMembers && <span className="rounded-full bg-k-orange px-2 py-0.5 font-bold text-k-navy">مخفية عن الأعضاء</span>}
                    {(plan.startDate || plan.endDate) && <span className="text-white/80">{plan.startDate ? fmtDate(plan.startDate) : "—"} ← {plan.endDate ? fmtDate(plan.endDate) : "—"}</span>}</div>
                  <h3 className="mt-1.5 text-xl font-extrabold">{plan.title}</h3>
                  {plan.goal && <p className="mt-1 text-sm text-white/85"><b>الهدف: </b>{plan.goal}</p>}
                </div>
                <div className="w-44 text-center">
                  <div className="text-3xl font-extrabold tabular-nums">{progress}%</div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-k-teal" style={{ width: `${progress}%` }} /></div>
                  <div className="mt-1 text-xs text-white/80">{done} من {total} بنود مكتملة</div>
                </div>
              </div>
            </header>
            <div className="space-y-3 p-5">
              {items.length === 0 ? <p className="text-sm text-muted">لا توجد بنود في الخطة بعد.</p> :
                <ul className="space-y-3">{items.map((it) => <ItemRow key={it.id} it={it} depth={0} canEdit={canEdit} meId={meId} parents={parents} members={members} events={events} />)}</ul>}
              {canEdit && (
                <div className="flex flex-wrap gap-3 border-t border-line pt-4">
                  <details className="w-full rounded-2xl bg-surface-2 p-4"><summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-k-teal"><Plus className="size-4" />إضافة مبادرة أو نشاط أو مخرج</summary><div className="mt-4"><ItemForm planId={plan.id} parents={parents} members={members} events={events} /></div></details>
                  <details className="w-full rounded-2xl bg-surface-2 p-4"><summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-k-blue"><Pencil className="size-4" />تعديل بيانات الخطة</summary><div className="mt-4"><PlanForm specializationId={specializationId} plan={plan} /></div>
                    <ActionForm action={deletePlan} className="mt-3" confirm="حذف الخطة كاملة ببنودها؟"><input type="hidden" name="id" value={plan.id} /><Submit className="btn btn-sm text-red-600 hover:bg-red-50">حذف الخطة</Submit></ActionForm></details>
                </div>
              )}
            </div>
          </section>
        );
      })}
      {canEdit && (
        <details className="k-card p-5" open={plans.length === 0}>
          <summary className="flex cursor-pointer list-none items-center gap-2 font-bold text-k-teal"><Plus className="size-5" />إنشاء خطة جديدة للمجموعة</summary>
          <div className="mt-4"><PlanForm specializationId={specializationId} /></div>
        </details>
      )}
    </div>
  );
}

/* ───────── التقويم الشهري ───────── */
const KIND_LABEL: Record<CalendarEntry["kind"], string> = { event: "فعالية", session: "لقاء", deadline: "موعد تسليم", plan: "بند خطة", milestone: "معلم/مخرج" };
const WEEKDAYS = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function MonthCalendar({ entries, month, baseHref }: { entries: CalendarEntry[]; month?: string; baseHref: string }) {
  const now = new Date();
  const [y, m] = month && /^\d{4}-\d{2}$/.test(month) ? month.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const first = new Date(y, m - 1, 1);
  const start = new Date(first); start.setDate(1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const byDay = new Map<string, CalendarEntry[]>();
  for (const e of entries) { const k = ymd(new Date(e.date)); byDay.set(k, [...(byDay.get(k) ?? []), e]); }
  const prev = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}`, next = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}`;
  const monthEntries = entries.filter((e) => { const d = new Date(e.date); return d.getFullYear() === y && d.getMonth() === m - 1; });
  const title = first.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" });
  return (
    <div className="k-card p-4 md:p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href={`${baseHref}&m=${prev}`} scroll={false} className="btn size-9 !p-0 rounded-full hover:bg-surface-2" aria-label="الشهر السابق"><ChevronRight className="size-5" /></Link>
        <h3 className="text-lg font-bold">{title}</h3>
        <Link href={`${baseHref}&m=${next}`} scroll={false} className="btn size-9 !p-0 rounded-full hover:bg-surface-2" aria-label="الشهر التالي"><ChevronLeft className="size-5" /></Link>
      </div>
      <div className="hidden grid-cols-7 gap-1 md:grid" role="grid" aria-label={`تقويم ${title}`}>
        {WEEKDAYS.map((d) => <div key={d} className="pb-1 text-center text-xs font-bold text-muted">{d}</div>)}
        {days.map((d) => {
          const list = byDay.get(ymd(d)) ?? [], inMonth = d.getMonth() === m - 1, today = ymd(d) === ymd(now);
          return (
            <div key={ymd(d)} className={cn("min-h-24 rounded-xl border p-1.5", inMonth ? "border-line bg-surface" : "border-transparent bg-surface-2/40 text-muted", today && "ring-2 ring-k-teal")}>
              <div className={cn("mb-1 text-xs font-bold tabular-nums", today && "text-k-teal")}>{d.getDate()}</div>
              <ul className="space-y-1">
                {list.slice(0, 3).map((e, i) => (
                  <li key={i}><Link href={e.href ?? "#"} title={`${KIND_LABEL[e.kind]}: ${e.title}`} className="block truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-white hover:brightness-110" style={{ background: e.color }}>{e.title}</Link></li>
                ))}
                {list.length > 3 && <li className="text-[10px] text-muted">+{list.length - 3} أخرى</li>}
              </ul>
            </div>
          );
        })}
      </div>
      {/* قائمة الأجندة: الجوال دائماً، وتحت التقويم على الشاشات الكبيرة */}
      <ul className="mt-4 space-y-2">
        {monthEntries.length === 0 && <li className="rounded-xl bg-surface-2 py-6 text-center text-sm text-muted">لا مواعيد في هذا الشهر</li>}
        {monthEntries.map((e, i) => (
          <li key={i}><Link href={e.href ?? "#"} className="flex items-center gap-3 rounded-xl p-2 hover:bg-surface-2">
            <span className="grid w-12 shrink-0 place-items-center rounded-xl py-1 text-white" style={{ background: e.color }}><b className="text-lg leading-none tabular-nums">{new Date(e.date).getDate()}</b><span className="text-[10px]">{new Date(e.date).toLocaleDateString("ar-SA-u-ca-gregory", { weekday: "short" })}</span></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{e.title}</span><span className="block truncate text-xs text-muted">{KIND_LABEL[e.kind]}{e.sub ? ` · ${e.sub}` : ""}</span></span>
          </Link></li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted">
        {[["#087EAE", "فعالية/لقاء"], ["#FFAA24", "موعد تسليم"], ["#3F7592", "بند خطة"], ["#7950E8", "معلم/مخرج"]].map(([c, l]) => <span key={l} className="flex items-center gap-1"><span className="size-2.5 rounded-full" style={{ background: c }} />{l}</span>)}
      </div>
    </div>
  );
}
