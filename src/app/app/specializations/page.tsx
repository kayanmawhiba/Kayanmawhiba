import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { mySpecializations } from "@/server/services/member";
import { latestDiagnostic } from "@/server/services/member";
import { Badge, DynIcon, Empty, PageHeader, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { joinSpecialization, leaveSpecialization } from "@/app/actions/member";

export const metadata = { title: "مجالاتي التخصصية" };
const ST: Record<string, string> = { active: "عضو", pending: "بانتظار الموافقة", ended: "منسحب" };

export default async function SpecsPage() {
  const user = await requireUser();
  const mine = await mySpecializations(user.id);
  const clubIds = (await db.select({ id: schema.memberships.clubId }).from(schema.memberships).where(and(eq(schema.memberships.userId, user.id), eq(schema.memberships.status, "active")))).map((x) => x.id);
  const available = clubIds.length ? await db.select({ s: schema.specializations, club: schema.clubs.name }).from(schema.specializations)
    .innerJoin(schema.clubs, eq(schema.clubs.id, schema.specializations.clubId))
    .where(and(inArray(schema.specializations.clubId, clubIds), eq(schema.specializations.active, true))).orderBy(asc(schema.specializations.sortOrder)) : [];
  const diag = await latestDiagnostic(user.id);
  const recIds = new Set(diag?.recommendations.filter((r) => r.type === "specialization").map((r) => r.id));
  const mineActive = new Set(mine.filter((m) => m.m.status !== "ended").map((m) => m.s.id));

  return (
    <div className="space-y-8">
      <PageHeader title="مجالاتي التخصصية" subtitle="المجالات التي تشارك فيها، والمجالات المتاحة في أنديتك" />
      {mine.filter((m) => m.m.status !== "ended").length === 0 ? <Empty title="لم تنضم إلى مجال بعد" hint="اختر من المجالات المتاحة أدناه، وننصحك بالاستفادة من نتائج اختبارك التشخيصي" icon="Shapes" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {mine.filter((m) => m.m.status !== "ended").map(({ s, m, clubName }) => (
            <div key={s.id} className="card overflow-hidden">
              <div className="flex items-center gap-3 p-5" style={{ background: `linear-gradient(135deg, ${s.color}22, transparent)` }}>
                <span className="grid size-12 place-items-center rounded-2xl text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-6" /></span>
                <div className="flex-1"><Link href={`/app/specializations/${s.id}`} className="font-bold hover:text-brand-600">{s.name}</Link><div className="text-xs text-muted">{clubName}</div></div>
                <Badge tone={statusTone(m.status)}>{ST[m.status]}</Badge>
              </div>
              <div className="flex gap-2 border-t border-line p-3">
                <Link href={`/app/specializations/${s.id}`} className="btn-primary btn-sm flex-1">دخول المجال</Link>
                <ActionForm action={leaveSpecialization} inlineMsg={false} confirm="هل تريد الانسحاب من هذا المجال؟"><input type="hidden" name="specializationId" value={s.id} /><Submit className="btn-outline btn-sm" pendingText="...">انسحاب</Submit></ActionForm>
              </div>
            </div>
          ))}
        </div>
      )}
      {available.filter((a) => !mineActive.has(a.s.id)).length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-semibold">مجالات متاحة لك</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {available.filter((a) => !mineActive.has(a.s.id)).map(({ s, club }) => (
              <div key={s.id} className="card flex flex-col p-5">
                <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl text-white" style={{ background: s.color }}><DynIcon name={s.icon} className="size-5" /></span>
                  <div className="flex-1"><div className="font-semibold">{s.name}</div><div className="text-xs text-muted">{club}</div></div>
                  {recIds.has(s.id) && <Badge tone="amber">مقترح لك ✨</Badge>}</div>
                <p className="mt-3 line-clamp-2 flex-1 text-sm text-muted">{s.description}</p>
                <ActionForm action={joinSpecialization} className="mt-4"><input type="hidden" name="specializationId" value={s.id} /><Submit className="btn-teal w-full">انضم</Submit></ActionForm>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
