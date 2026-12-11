import Link from "next/link";
import { Telescope, UsersRound } from "lucide-react";
import { requireUser } from "@/server/auth";
import { myInterestGroups, myCommunities } from "@/server/services/structure";
import { ConceptGuide, Encourage, GroupCard } from "@/components/member/kayan";

export const metadata = { title: "مجموعات اهتماماتي" };

export default async function MyGroupsPage() {
  const user = await requireUser();
  const [groups, comms] = await Promise.all([myInterestGroups(user.id), myCommunities(user.id)]);
  const enabled = comms.all.some((x) => x.c.interestGroupsEnabled);
  const active = groups.filter((g) => g.status === "active"), pending = groups.filter((g) => g.status === "pending");
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-extrabold"><UsersRound className="size-8 text-k-blue" />مجموعات اهتماماتي</h1>
          <p className="mt-1 text-muted">المجموعات التي انضممت إليها فعلاً وتشارك في خططها وأنشطتها. يمكنك الانضمام إلى أكثر من مجموعة وتحديد إحداها رئيسية.</p>
        </div>
        {enabled && <Link href="/app/specializations/explore" className="btn bg-k-violet text-white hover:brightness-110"><Telescope className="size-5" />انضم إلى مجموعة أخرى</Link>}
      </header>
      <ConceptGuide current="groups" hasGroups={enabled} />
      {!enabled ? (
        <Encourage title="مجموعات الاهتمام في مجتمع كيان موهبة" text="مجموعات الاهتمام متاحة لأعضاء المجتمعات التي تتيحها. يمكنك متابعة برامج مجتمعك وأنشطته من صفحة «مجتمعي»." href="/app/community" cta="اذهب إلى مجتمعي" icon="Building" />
      ) : groups.length === 0 ? (
        <Encourage title="لم تنضم إلى مجموعة اهتمام بعد" text="استكشف المجموعات المتاحة واطلب الانضمام إلى ما يناسب شغفك؛ نقترح عليك ما يتوافق مع ميولك ونتائج تشخيصك." href="/app/specializations/explore" cta="استكشف مجموعات الاهتمام" icon="Telescope" />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{active.map((g) => <GroupCard key={g.id} g={g} />)}</div>
          {pending.length > 0 && <section><h2 className="mb-3 text-lg font-bold">طلبات بانتظار الموافقة</h2><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{pending.map((g) => <GroupCard key={g.id} g={g} />)}</div></section>}
        </>
      )}
    </div>
  );
}
