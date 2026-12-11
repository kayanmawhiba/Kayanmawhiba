import Link from "next/link";
import { Heart, Sparkles, Telescope, UserRound, UsersRound } from "lucide-react";
import { requireUser } from "@/server/auth";
import { exploreGroups, hasInterestGroups } from "@/server/services/structure";
import { ActionForm, Submit } from "@/components/client";
import { joinSpecialization } from "@/app/actions/member";
import { DynIcon } from "@/components/ui";
import { ConceptGuide, Encourage } from "@/components/member/kayan";

export const metadata = { title: "استكشف مجموعات الاهتمام" };

export default async function ExploreGroups({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const user = await requireUser();
  let groups = await exploreGroups(user.id);
  const all = groups.length === 0 && (await hasInterestGroups(user.id));
  if (q) groups = groups.filter((g) => `${g.name} ${g.description ?? ""}`.includes(q));
  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-l from-k-violet via-[#5B3FD6] to-k-navy p-6 text-white md:p-8">
        <div className="k-geo absolute inset-0 opacity-25" aria-hidden />
        <div className="relative max-w-3xl">
          <h1 className="flex items-center gap-3 text-3xl font-extrabold"><Telescope className="size-8" />استكشف مجموعات الاهتمام</h1>
          <p className="mt-2 text-white/90">مجموعات الاهتمام المتاحة في مجتمعك التي لم تنضم إليها بعد، مرتبة حسب ميولك. الانضمام يتم بطلب، ويمكنك الانضمام إلى أكثر من مجموعة.</p>
          <form className="mt-4 max-w-md"><input name="q" defaultValue={q} placeholder="ابحث عن مجموعة..." aria-label="بحث في المجموعات" className="h-11 w-full rounded-full border border-white/20 bg-white/15 px-5 text-white outline-none placeholder:text-white/60 focus:bg-white/20" /></form>
        </div>
      </header>
      <ConceptGuide current="explore" />
      {groups.length === 0 ? (
        <Encourage title={q ? "لا نتائج مطابقة" : all ? "انضممت إلى كل المجموعات المتاحة" : "لا توجد مجموعات متاحة لك"} text={q ? "جرّب كلمة أخرى." : all ? "تجد مجموعاتك في «مجموعات اهتماماتي»." : "مجموعات الاهتمام متاحة لأعضاء المجتمعات التي تتيحها، مثل مجتمع كيان موهبة."} href={q ? "/app/specializations/explore" : all ? "/app/specializations" : "/app/community"} cta={q ? "عرض الكل" : all ? "مجموعات اهتماماتي" : "مجتمعي"} icon="Telescope" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => {
            const full = g.capacity != null && g.members >= g.capacity;
            return (
              <article key={g.id} className="relative flex flex-col overflow-hidden rounded-[1.5rem] border border-line bg-surface transition hover:-translate-y-0.5 hover:shadow-lg">
                <span className="absolute inset-x-0 top-0 h-1.5" style={{ background: g.color }} aria-hidden />
                <div className="flex items-start gap-3 p-5 pb-2">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: g.color }}><DynIcon name={g.icon} className="size-6" /></span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/app/specializations/${g.id}`} className="block truncate text-lg font-bold hover:text-k-blue">{g.name}</Link>
                    <p className="flex items-center gap-3 text-xs text-muted"><span className="flex items-center gap-1"><UserRound className="size-3.5" />{g.supervisor ?? "—"}</span><span className="flex items-center gap-1"><UsersRound className="size-3.5" />{g.members}{g.capacity ? `/${g.capacity}` : ""}</span></p>
                  </div>
                </div>
                {(g.matched || g.recommended) && (
                  <div className="mx-5 mt-1 space-y-1 rounded-xl bg-surface-2 px-3 py-2 text-xs">
                    {g.matched && <p className="flex items-start gap-1.5"><Heart className="mt-0.5 size-3.5 shrink-0 text-k-teal" /><span>لأنك تميل إلى: <b>{g.matched}</b></span></p>}
                    {g.recommended && <p className="flex items-center gap-1.5"><Sparkles className="size-3.5 shrink-0 text-k-orange" /><span>رشّحها لك الاختبار التشخيصي</span></p>}
                  </div>
                )}
                <p className="line-clamp-3 flex-1 px-5 pt-3 text-sm text-muted">{g.description}</p>
                <div className="flex gap-2 p-5">
                  <Link href={`/app/specializations/${g.id}`} className="btn-outline btn-sm flex-1">التفاصيل</Link>
                  {g.my_status === "active" ? <Link href={`/app/specializations/${g.id}`} className="btn btn-sm flex-1 bg-k-teal text-white">أنت عضو ←</Link>
                    : g.my_status === "pending" ? <span className="btn btn-sm flex-1 cursor-default bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">قيد المراجعة</span>
                    : full ? <span className="btn btn-sm flex-1 cursor-default bg-surface-2 text-muted">مكتملة</span>
                    : <ActionForm action={joinSpecialization} className="flex-1" inlineMsg={false}><input type="hidden" name="specializationId" value={g.id} /><Submit className="btn btn-sm w-full text-white hover:brightness-110" style={{ background: g.color }}>اطلب الانضمام</Submit></ActionForm>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
