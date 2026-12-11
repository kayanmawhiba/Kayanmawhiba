import Link from "next/link";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { myClubs } from "@/server/services/member";
import { checkAudience, audienceLabel } from "@/server/services/eligibility";
import { Badge, Empty, PageHeader, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { requestClubJoin } from "@/app/actions/member";
import { ADMISSION, CLUB_KIND, MEMBERSHIP_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "مجتمعاتي وأنديتي" };

export default async function ClubsPage() {
  const user = await requireUser();
  const mine = await myClubs(user.id);
  const mineIds = new Set(mine.filter((m) => m.m.status !== "ended").map((m) => m.c.id));
  const all = await db.select().from(schema.clubs).where(and(eq(schema.clubs.active, true), ne(schema.clubs.visibility, "hidden"))).orderBy(asc(schema.clubs.sortOrder));
  const counts = await db.select({ clubId: schema.memberships.clubId, c: sql<number>`count(*)::int` }).from(schema.memberships).where(eq(schema.memberships.status, "active")).groupBy(schema.memberships.clubId);
  const others = all.filter((c) => !mineIds.has(c.id));
  const profile = user.profile ? { gender: user.profile.gender, birthDate: user.profile.birthDate } : null;

  return (
    <div className="space-y-8">
      <PageHeader title="مجتمعاتي وأنديتي" subtitle="الأندية والمجتمعات التي تنتمي إليها، واكتشف المزيد" />
      {mine.length === 0 ? <Empty title="لم تنضم إلى أي نادٍ بعد" hint="بعد مراجعة طلبك سيتم توجيهك للمجتمع المناسب، ويمكنك أيضاً طلب الانضمام للأندية المتاحة أدناه." icon="Building" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {mine.filter((m) => m.m.status !== "ended").map(({ m, c }) => (
            <Link key={c.id} href={`/app/clubs/${c.id}`} className="card card-hover overflow-hidden">
              <div className="h-20" style={{ background: `linear-gradient(135deg, ${c.color}, #0B1F3A)` }} />
              <div className="-mt-8 px-5 pb-5">
                <div className="grid size-14 place-items-center rounded-2xl border-4 border-surface text-xl font-bold text-white" style={{ background: c.color }}>{c.logoUrl ? <img src={c.logoUrl} alt="" className="size-full rounded-xl object-cover" /> : c.name[0]}</div>
                <div className="mt-2 flex items-center justify-between"><h3 className="font-bold">{c.name}</h3><Badge tone={statusTone(m.status)}>{MEMBERSHIP_STATUS[m.status]}</Badge></div>
                <p className="mt-1 text-xs text-muted">{CLUB_KIND[c.kind]} · عضو منذ {fmtDate(m.joinedAt)}</p>
                <p className="mt-2 line-clamp-2 text-sm text-muted">{c.description}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-semibold">اكتشف أندية ومجتمعات أخرى</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {others.map((c) => {
              const elig = checkAudience(profile, { gender: c.targetGender, minAge: c.minAge, maxAge: c.maxAge });
              return (
                <div key={c.id} className="card flex flex-col p-5">
                  <div className="flex items-center justify-between"><Badge color={c.color}>{CLUB_KIND[c.kind]}</Badge><span className="text-xs text-muted">{counts.find((x) => x.clubId === c.id)?.c ?? 0} عضو</span></div>
                  <h3 className="mt-2 font-bold">{c.name}</h3>
                  <p className="mt-1 line-clamp-3 flex-1 text-sm text-muted">{c.description}</p>
                  <div className="mt-3 space-y-1 text-xs text-muted"><div>الفئة: {audienceLabel({ gender: c.targetGender, minAge: c.minAge, maxAge: c.maxAge })}</div><div>القبول: {ADMISSION[c.admissionMethod]}</div>{c.membershipConditions && <div>الشروط: {c.membershipConditions}</div>}</div>
                  <div className="mt-4">
                    {!elig.ok ? <p className="text-xs text-amber-600">غير متاح لك: {elig.reason}</p>
                      : !c.registrationOpen ? <p className="text-xs text-muted">التسجيل مغلق حالياً</p>
                      : c.admissionMethod === "invite" ? <p className="text-xs text-muted">الانضمام بالدعوة فقط</p>
                      : <ActionForm action={requestClubJoin}><input type="hidden" name="clubId" value={c.id} /><Submit className="btn-teal w-full">{c.admissionMethod === "open" ? "انضم الآن" : "طلب انضمام"}</Submit></ActionForm>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
