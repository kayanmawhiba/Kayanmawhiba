import Link from "next/link";
import { Compass, Info, Sparkles } from "lucide-react";
import { requireUser } from "@/server/auth";
import { interestProfile, groupsForInterests } from "@/server/services/structure";
import { ActionForm, Submit } from "@/components/client";
import { saveInterestProfile } from "@/app/actions/member";
import { DynIcon } from "@/components/ui";
import { KSection } from "@/components/member/home";
import { InterestTile } from "@/components/member/kayan";

export const metadata = { title: "مجالات اهتماماتي" };

export default async function InterestsPage() {
  const user = await requireUser();
  const [p, matches] = await Promise.all([interestProfile(user.id), groupsForInterests(user.id)]);
  const state = new Map<string, { kind: string; level: number | null }>();
  for (const x of p.explore) state.set(x.i.id, { kind: "explore", level: null });
  for (const x of p.favorites) state.set(x.i.id, { kind: "interest", level: x.mi.level });
  const disc = new Map(p.discovered.map((d) => [d.i.id, d.score]));
  const cats = [...new Set(p.all.map((i) => i.category ?? "عام"))];

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-l from-k-teal via-k-steel to-k-navy p-6 text-white md:p-8">
        <div className="k-geo absolute inset-0 opacity-25" aria-hidden />
        <div className="relative max-w-3xl">
          <h1 className="flex items-center gap-3 text-3xl font-extrabold"><Compass className="size-8" />مجالات اهتماماتي</h1>
          <p className="mt-2 text-white/90">المجالات التي تميل إليها وترغب في استكشافها. نستخدمها لاقتراح الفعاليات ومجموعات الاهتمام المناسبة لك، ولا يؤدي اختيارها إلى الانضمام لأي مجموعة.</p>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <ActionForm action={saveInterestProfile} className="space-y-6">
          {cats.map((cat) => (
            <KSection key={cat} title={cat} icon="Shapes" iconColor="text-k-teal">
              <ul className="grid gap-3 md:grid-cols-2">
                {p.all.filter((i) => (i.category ?? "عام") === cat).map((i) => {
                  const st = state.get(i.id);
                  return (
                    <li key={i.id} className="rounded-2xl border border-line p-3 has-[input[value=interest]:checked]:border-k-teal has-[input[value=interest]:checked]:bg-k-teal/5 has-[input[value=explore]:checked]:border-k-violet has-[input[value=explore]:checked]:bg-k-violet/5">
                      <div className="flex items-center gap-3">
                        <span className="k-icon size-10 bg-surface-2 text-k-steel"><DynIcon name={i.icon ?? "Sparkles"} className="size-5" /></span>
                        <span className="min-w-0 flex-1"><b className="block truncate">{i.name}</b>
                          {disc.has(i.id) && <span className="text-xs text-k-violet">اكتُشف من التشخيص · {disc.get(i.id)}%</span>}</span>
                      </div>
                      <fieldset className="mt-3 flex flex-wrap gap-1.5" aria-label={`حالة ${i.name}`}>
                        {([["", "لا يهمني"], ["interest", "أميل إليه"], ["explore", "أرغب في استكشافه"]] as const).map(([v, l]) => (
                          <label key={v} className="cursor-pointer rounded-full border border-line px-3 py-1 text-xs font-semibold has-[:checked]:border-k-navy has-[:checked]:bg-k-navy has-[:checked]:text-white">
                            <input type="radio" name={`st_${i.id}`} value={v} defaultChecked={(st?.kind ?? "") === v} className="sr-only" />{l}
                          </label>
                        ))}
                        <select name={`level_${i.id}`} defaultValue={st?.level ?? ""} aria-label={`مستوى اهتمامك بـ${i.name}`} className="input !h-7 !w-auto !py-0 text-xs">
                          <option value="">المستوى</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}
                        </select>
                      </fieldset>
                    </li>
                  );
                })}
              </ul>
            </KSection>
          ))}
          <div className="sticky bottom-20 z-10 flex justify-end lg:bottom-4"><Submit className="btn bg-k-navy px-6 text-white shadow-lg hover:brightness-110">حفظ اهتماماتي</Submit></div>
        </ActionForm>

        <aside className="space-y-6">
          <KSection title="ملخص ملفي" icon="UserRound">
            <div className="space-y-2">
              {p.favorites.length + p.explore.length === 0 && <p className="text-sm text-muted">لم تحدد مجالات بعد.</p>}
              {p.favorites.map((x) => <InterestTile key={x.i.id} name={x.i.name} icon={x.i.icon} source={x.mi.source} level={x.mi.level} />)}
              {p.explore.map((x) => <InterestTile key={x.i.id} name={x.i.name} icon={x.i.icon} explore />)}
            </div>
          </KSection>
          {!p.hasDiagnostic && (
            <div className="rounded-[1.5rem] bg-k-violet/5 p-5 ring-1 ring-k-violet/20">
              <p className="flex items-center gap-2 font-bold"><Sparkles className="size-5 text-k-violet" />اكتشف ميولك</p>
              <p className="mt-1 text-sm text-muted">الاختبار التشخيصي يساعدك على اكتشاف مجالات قد لا تعرف أنك تميل إليها.</p>
              <Link href="/app/diagnostic" className="btn btn-sm mt-3 bg-k-violet text-white hover:brightness-110">ابدأ الاختبار</Link>
            </div>
          )}
          {matches.length > 0 && (
            <KSection title="مجموعات تناسب اهتماماتك" icon="Shapes" iconColor="text-k-violet">
              <ul className="space-y-2">{matches.map((g) => (
                <li key={g.id}><Link href={`/app/specializations/${g.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-surface-2">
                  <span className="grid size-9 place-items-center rounded-xl text-white" style={{ background: g.color }}><DynIcon name={g.icon} className="size-4" /></span>
                  <span className="min-w-0"><b className="block truncate text-sm">{g.name}</b><span className="block truncate text-xs text-muted">يرتبط بـ: {g.interests}</span></span></Link></li>))}</ul>
              <p className="mt-3 flex gap-1.5 text-xs text-muted"><Info className="size-3.5 shrink-0" />الانضمام يتم بطلب من صفحة المجموعة.</p>
            </KSection>
          )}
        </aside>
      </div>
    </div>
  );
}
