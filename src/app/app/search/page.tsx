import Link from "next/link";
import { and, asc, eq, inArray, ne, or } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { myGroups, upcomingEventsFor } from "@/server/services/member";
import { memberScopes } from "@/server/services/events";
import { DynIcon, Empty, PageHeader } from "@/components/ui";
import { icons } from "lucide-react";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "البحث" };

type Hit = { href: string; title: string; sub?: string | null; icon: keyof typeof icons; color: string };
const KINDS = [
  { key: "all", label: "الكل" }, { key: "events", label: "الفعاليات" }, { key: "clubs", label: "المجتمعات" },
  { key: "specs", label: "مجموعات الاهتمام" }, { key: "groups", label: "فرقي" }, { key: "library", label: "المكتبة" },
] as const;

const norm = (s: string) => s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ً-ْ]/g, "");

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; kind?: string }> }) {
  const user = await requireUser();
  const { q: rawQ = "", kind: rawKind } = await searchParams;
  const q = rawQ.trim().slice(0, 80);
  const kind = KINDS.some((k) => k.key === rawKind) ? rawKind! : "all";
  const sections: { key: string; title: string; hits: Hit[] }[] = [];

  if (q.length >= 2) {
    const n = norm(q);
    const match = (...parts: (string | null | undefined)[]) => norm(parts.filter(Boolean).join(" ")).includes(n);
    const sc = await memberScopes(user.id);
    const libConds = [eq(schema.libraryItems.scopeType, "platform")];
    if (sc.clubIds.length) libConds.push(and(eq(schema.libraryItems.scopeType, "club"), inArray(schema.libraryItems.scopeId, sc.clubIds))!);
    if (sc.specIds.length) libConds.push(and(eq(schema.libraryItems.scopeType, "specialization"), inArray(schema.libraryItems.scopeId, sc.specIds))!);
    if (sc.groupIds.length) libConds.push(and(eq(schema.libraryItems.scopeType, "group"), inArray(schema.libraryItems.scopeId, sc.groupIds))!);
    const [events, clubs, specs, groups, lib] = await Promise.all([
      upcomingEventsFor(user.id, 100),
      db.select().from(schema.clubs).where(and(eq(schema.clubs.active, true), ne(schema.clubs.visibility, "hidden"))).orderBy(asc(schema.clubs.sortOrder)),
      sc.clubIds.length ? db.select({ s: schema.specializations, club: schema.clubs.name }).from(schema.specializations).innerJoin(schema.clubs, eq(schema.clubs.id, schema.specializations.clubId))
        .where(and(inArray(schema.specializations.clubId, sc.clubIds), eq(schema.specializations.active, true))) : Promise.resolve([]),
      myGroups(user.id),
      db.select().from(schema.libraryItems).where(or(...libConds)),
    ]);
    sections.push(
      { key: "events", title: "الفعاليات", hits: events.filter(({ e, t }) => match(e.title, e.summary, e.description, t?.name)).map(({ e, t }) => ({ href: `/app/events/${e.id}`, title: e.title, sub: `${t?.name ?? "فعالية"} · ${fmtDateTime(e.startAt)}`, icon: (t?.icon as keyof typeof icons) ?? "CalendarDays", color: t?.color ?? "#087EAE" })) },
      { key: "clubs", title: "المجتمعات", hits: clubs.filter((c) => match(c.name, c.description)).map((c) => ({ href: `/app/communities/${c.id}`, title: c.name, sub: c.description, icon: "Building", color: c.color ?? "#142B55" })) },
      { key: "specs", title: "مجموعات الاهتمام", hits: specs.filter(({ s }) => match(s.name, s.description)).map(({ s, club }) => ({ href: `/app/specializations/${s.id}`, title: s.name, sub: club, icon: (s.icon as keyof typeof icons) ?? "Shapes", color: s.color ?? "#12B8B0" })) },
      { key: "groups", title: "مجموعاتي", hits: groups.filter(({ g }) => match(g.name, g.description)).map(({ g, gm }) => ({ href: gm.status === "invited" ? "/app/notifications?tab=invites" : `/app/groups/${g.id}`, title: g.name, sub: gm.status === "invited" ? "دعوة بانتظار ردك" : g.description, icon: "Users", color: "#7950E8" })) },
      { key: "library", title: "المكتبة", hits: lib.filter((i) => match(i.title, i.description)).map((i) => ({ href: i.url ?? `/app/library?q=${encodeURIComponent(i.title)}`, title: i.title, sub: i.description, icon: "BookOpen", color: "#FFAA24" })) },
    );
  }
  const shown = sections.filter((s) => (kind === "all" || s.key === kind) && s.hits.length);
  const total = sections.reduce((a, s) => a + s.hits.length, 0);
  const qs = (k: string) => `/app/search?q=${encodeURIComponent(q)}${k === "all" ? "" : `&kind=${k}`}`;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="البحث" subtitle="ابحث في الفعاليات والمجتمعات ومجموعات الاهتمام وفرقك والمكتبة" />
      <form action="/app/search" className="k-card mb-5 flex gap-2 p-2">
        <input name="q" defaultValue={q} autoFocus className="input flex-1 border-0 shadow-none" placeholder="اكتب كلمة للبحث..." aria-label="كلمة البحث" />
        {kind !== "all" && <input type="hidden" name="kind" value={kind} />}
        <button className="btn bg-k-blue text-white hover:brightness-110">بحث</button>
      </form>
      {q.length < 2 ? <Empty title="ابدأ البحث" hint="اكتب حرفين على الأقل." icon="Search" /> : (
        <>
          <nav className="mb-5 flex gap-2 overflow-x-auto pb-1" aria-label="تصفية النتائج">
            {KINDS.map((k) => {
              const c = k.key === "all" ? total : sections.find((s) => s.key === k.key)?.hits.length ?? 0;
              const active = k.key === kind;
              return <Link key={k.key} href={qs(k.key)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ${active ? "bg-k-navy text-white dark:bg-k-blue" : "bg-surface text-muted ring-1 ring-line hover:text-fg"}`}>{k.label}<span className="text-xs opacity-75">{c}</span></Link>;
            })}
          </nav>
          {shown.length === 0 ? <Empty title={`لا نتائج لـ«${q}»`} hint="جرّب كلمة أخرى أو صنفاً مختلفاً." icon="SearchX" /> : (
            <div className="space-y-5">{shown.map((s) => (
              <section key={s.key} className="k-card p-4">
                <h2 className="mb-2 font-bold">{s.title} <span className="text-sm font-normal text-muted">({s.hits.length})</span></h2>
                <ul className="divide-y divide-line">{s.hits.slice(0, kind === "all" ? 5 : 50).map((h, i) => (
                  <li key={h.href + i}><Link href={h.href} className="flex items-center gap-3 py-2.5 hover:text-k-blue">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: h.color }}><DynIcon name={h.icon} className="size-5" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{h.title}</span>{h.sub && <span className="block truncate text-sm text-muted">{h.sub}</span>}</span>
                  </Link></li>))}</ul>
                {kind === "all" && s.hits.length > 5 && <Link href={qs(s.key)} className="mt-2 inline-block text-sm font-semibold text-k-blue">عرض كل النتائج ({s.hits.length})</Link>}
              </section>))}</div>
          )}
        </>
      )}
    </div>
  );
}
