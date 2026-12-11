import Link from "next/link";
import { ArrowLeft, Heart, Info, Sparkles } from "lucide-react";
import { requireUser } from "@/server/auth";
import { interestProfile, hasInterestGroups } from "@/server/services/structure";
import { ActionForm, Submit } from "@/components/client";
import { saveInterestProfile } from "@/app/actions/member";
import { DynIcon } from "@/components/ui";
import { KSection } from "@/components/member/home";
import { ConceptGuide, InterestChip } from "@/components/member/kayan";

export const metadata = { title: "مجالات اهتماماتي" };

const CHOICES = [["", "—"], ["interest", "أميل إليه"], ["explore", "أرغب في استكشافه"]] as const;

export default async function InterestsPage() {
  const user = await requireUser();
  const [p, groups] = await Promise.all([interestProfile(user.id), hasInterestGroups(user.id)]);
  const state = new Map<string, { kind: string; level: number | null }>();
  for (const x of p.explore) state.set(x.i.id, { kind: "explore", level: null });
  for (const x of p.favorites) state.set(x.i.id, { kind: "interest", level: x.mi.level });
  const disc = new Map(p.discovered.map((d) => [d.i.id, d.score]));
  const cats = [...new Set(p.all.map((i) => i.category ?? "عام"))];
  const discoveredOnly = p.discovered.filter((d) => !state.has(d.i.id));
  const chosen = p.favorites.length + p.explore.length;

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-l from-k-teal via-k-steel to-k-navy p-6 text-white md:p-8">
        <div className="k-geo absolute inset-0 opacity-25" aria-hidden />
        <div className="relative max-w-3xl">
          <h1 className="flex items-center gap-3 text-3xl font-extrabold"><Heart className="size-8" />مجالات اهتماماتي</h1>
          <p className="mt-2 text-white/90">ميولك: المجالات التي تحبها أو ترغب في استكشافها. هي جزء من ملفك الشخصي وليست عضوية؛ نستخدمها لنقترح عليك الفعاليات والمجموعات المناسبة.</p>
        </div>
      </header>

      <ConceptGuide current="interests" hasGroups={groups} />

      <KSection title={`ميولي (${chosen})`} icon="Heart" iconColor="text-k-teal">
        {chosen + discoveredOnly.length === 0
          ? <p className="text-sm text-muted">لم تحدد مجالات بعد. اختر من القائمة أدناه ما تميل إليه.</p>
          : <div className="flex flex-wrap gap-2">
              {p.favorites.map((x) => <InterestChip key={x.i.id} name={x.i.name} icon={x.i.icon} tag={x.mi.level ? "★".repeat(x.mi.level) : "أميل إليه"} />)}
              {p.explore.map((x) => <InterestChip key={x.i.id} name={x.i.name} icon={x.i.icon} tone="violet" tag="أستكشفه" />)}
              {discoveredOnly.map((d) => <InterestChip key={d.i.id} name={d.i.name} icon={d.i.icon} tone="muted" tag={`من التشخيص ${d.score}%`} />)}
            </div>}
        {discoveredOnly.length > 0 && <p className="mt-3 flex gap-1.5 text-xs text-muted"><Sparkles className="size-3.5 shrink-0 text-k-violet" />المجالات الرمادية اكتشفها الاختبار التشخيصي؛ أضفها إلى ميولك إن وافقت عليها.</p>}
        {!p.hasDiagnostic && <p className="mt-3 text-sm"><Link href="/app/diagnostic" className="font-semibold text-k-violet hover:underline">أجرِ الاختبار التشخيصي</Link> <span className="text-muted">لاكتشاف مجالات قد لا تعرف أنك تميل إليها.</span></p>}
      </KSection>

      <ActionForm action={saveInterestProfile} className="space-y-6">
        <KSection title="اختر ميولك" icon="SlidersHorizontal" iconColor="text-k-blue">
          <div className="space-y-6">
            {cats.map((cat) => (
              <fieldset key={cat}>
                <legend className="mb-2 text-xs font-bold text-muted">{cat}</legend>
                <ul className="grid gap-2 md:grid-cols-2">
                  {p.all.filter((i) => (i.category ?? "عام") === cat).map((i) => {
                    const st = state.get(i.id);
                    return (
                      <li key={i.id} className="group flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line px-3 py-2 has-[input[value=interest]:checked]:border-k-teal/60 has-[input[value=interest]:checked]:bg-k-teal/5 has-[input[value=explore]:checked]:border-k-violet/60 has-[input[value=explore]:checked]:bg-k-violet/5">
                        <DynIcon name={i.icon ?? "Sparkles"} className="size-5 shrink-0 text-k-steel" />
                        <span className="min-w-0 flex-1"><b className="block truncate text-sm">{i.name}</b>
                          {disc.has(i.id) && <span className="text-[11px] text-k-violet">التشخيص: {disc.get(i.id)}%</span>}</span>
                        <span role="radiogroup" aria-label={`ميلك إلى ${i.name}`} className="flex rounded-full bg-surface-2 p-0.5">
                          {CHOICES.map(([v, l]) => (
                            <label key={v} className="cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold text-muted has-[:checked]:bg-k-navy has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-k-blue">
                              <input type="radio" name={`st_${i.id}`} value={v} defaultChecked={(st?.kind ?? "") === v} className="sr-only" />{l}
                            </label>
                          ))}
                        </span>
                        <select name={`level_${i.id}`} defaultValue={st?.level ?? ""} aria-label={`مقدار ميلك إلى ${i.name}`} className="input hidden !h-7 !w-auto !py-0 text-xs group-has-[input[value=interest]:checked]:block">
                          <option value="">مقدار الميل</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}
                        </select>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            ))}
          </div>
        </KSection>
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-3 lg:bottom-4">
          <span className="flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1.5 text-xs text-muted shadow-sm backdrop-blur"><Info className="size-3.5" />حفظ ميولك لا يضمّك إلى أي مجموعة</span>
          <Submit className="btn bg-k-navy px-6 text-white shadow-lg hover:brightness-110">حفظ ميولي</Submit>
        </div>
      </ActionForm>

      {groups && (
        <Link href="/app/specializations/explore" className="group flex items-center gap-4 rounded-[1.5rem] bg-k-violet/5 p-5 ring-1 ring-k-violet/20 transition hover:bg-k-violet/10">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-k-violet text-white"><DynIcon name="Telescope" className="size-6" /></span>
          <span className="flex-1"><b className="block">الخطوة التالية: استكشف المجموعات</b><span className="text-sm text-muted">نرتّب لك مجموعات الاهتمام حسب ميولك، ومنها تطلب الانضمام إلى ما يناسبك.</span></span>
          <ArrowLeft className="size-5 text-k-violet transition group-hover:-translate-x-1" />
        </Link>
      )}
    </div>
  );
}
