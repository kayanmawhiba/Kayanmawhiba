import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { Lock } from "lucide-react";
import { requireUser } from "@/server/auth";
import { db, schema } from "@/server/db";
import { totalPoints, levelInfo, leaderboard, memberMetrics } from "@/server/services/gamification";
import { getSettings } from "@/server/services/settings";
import { Avatar, Badge, Card, DynIcon, Empty, PageHeader, Progress, Stat, Tabs, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { addAchievement } from "@/app/actions/member";
import { ACH_KIND, ACH_STATUS, BADGE_METRIC } from "@/lib/labels";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "إنجازاتي" };

export default async function AchievementsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab = "overview" } = await searchParams;
  const user = await requireUser();
  const s = await getSettings();
  const points = await totalPoints(user.id);
  const [level, badges, owned, certs, achs, history, metrics, board] = await Promise.all([
    levelInfo(points), db.select().from(schema.badges).where(eq(schema.badges.active, true)),
    db.select().from(schema.userBadges).where(eq(schema.userBadges.userId, user.id)),
    db.select().from(schema.certificates).where(eq(schema.certificates.userId, user.id)).orderBy(desc(schema.certificates.issuedAt)),
    db.select().from(schema.achievements).where(eq(schema.achievements.userId, user.id)).orderBy(desc(schema.achievements.createdAt)),
    db.select().from(schema.pointTransactions).where(eq(schema.pointTransactions.userId, user.id)).orderBy(desc(schema.pointTransactions.createdAt)).limit(30),
    memberMetrics(user.id), s.leaderboard_enabled ? leaderboard(Number(s.leaderboard_size)) : Promise.resolve([]),
  ]);
  const ownedIds = new Set(owned.map((o) => o.badgeId));
  return (
    <div className="space-y-6">
      <PageHeader title="إنجازاتي" subtitle="النقاط والمستويات والشارات والشهادات وسجل إنجازاتك" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="مجموع النقاط" value={points} icon="Sparkles" tone="amber" />
        <Stat label="المستوى الحالي" value={level.current?.name ?? "—"} icon="TrendingUp" tone="teal" hint={level.next ? `التالي: ${level.next.name} (${level.next.minPoints})` : undefined} />
        <Stat label="الشارات" value={`${ownedIds.size} / ${badges.length}`} icon="Award" tone="violet" />
        <Stat label="الشهادات" value={certs.length} icon="GraduationCap" tone="blue" />
      </div>
      <Card><div className="flex items-center justify-between text-sm"><span>{level.current?.name}</span><span className="text-muted">{level.progress}%</span><span>{level.next?.name ?? "🏆"}</span></div><Progress value={level.progress} className="mt-2 h-3" /></Card>
      <Tabs active={tab} tabs={[{ key: "overview", label: "الشارات", href: "?tab=overview" }, { key: "certs", label: "الشهادات", href: "?tab=certs", count: certs.length }, { key: "record", label: "سجل الإنجازات", href: "?tab=record", count: achs.length }, { key: "points", label: "سجل النقاط", href: "?tab=points" }, ...(s.leaderboard_enabled ? [{ key: "board", label: "لوحة المتصدرين", href: "?tab=board" }] : [])]} />
      {tab === "overview" && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">{badges.map((b) => { const has = ownedIds.has(b.id); const cur = metrics[b.rule.metric] ?? 0; return (
          <div key={b.id} className={`card flex flex-col items-center p-4 text-center ${has ? "" : "opacity-60"}`}>
            <span className="relative grid size-16 place-items-center rounded-full text-white shadow-lg" style={{ background: has ? b.color : "#94A3B8" }}><DynIcon name={b.icon} className="size-7" />{!has && <Lock className="absolute -bottom-1 -left-1 size-5 rounded-full bg-surface p-0.5 text-muted" />}</span>
            <div className="mt-3 text-sm font-semibold">{b.name}</div><p className="mt-1 text-[11px] text-muted">{b.description}</p>
            {!has && b.rule.metric !== "manual" && b.rule.min ? <><Progress value={(cur / b.rule.min) * 100} className="mt-2 h-1.5" /><span className="mt-1 text-[10px] text-muted">{BADGE_METRIC[b.rule.metric]}: {cur}/{b.rule.min}</span></> : null}
          </div>); })}</div>
      )}
      {tab === "certs" && (certs.length === 0 ? <Empty title="لا توجد شهادات بعد" hint="تُصدر الشهادات عند استيفاء شروط الحضور في الفعاليات" icon="GraduationCap" /> : (
        <div className="grid gap-4 md:grid-cols-2">{certs.map((c) => <div key={c.id} className="card flex items-center gap-4 p-4"><span className="grid size-12 place-items-center rounded-xl bg-amber-100 text-amber-600"><DynIcon name="award" className="size-6" /></span><div className="flex-1"><div className="font-semibold">{c.title}</div><div className="text-xs text-muted">{fmtDate(c.issuedAt)} · {c.code}</div></div><Link href={`/app/achievements/certificate/${c.id}`} className="btn-outline btn-sm">عرض</Link></div>)}</div>
      ))}
      {tab === "record" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card title="إضافة إنجاز" className="lg:order-2">
            <ActionForm action={addAchievement} resetOnSuccess className="space-y-3">
              <input name="title" required className="input" placeholder="عنوان الإنجاز" />
              <select name="kind" className="input">{Object.entries(ACH_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <input name="achievedAt" type="date" className="input" />
              <textarea name="description" rows={3} className="input" placeholder="وصف مختصر" />
              <input name="evidenceUrl" type="url" dir="ltr" className="input" placeholder="رابط الإثبات (اختياري)" />
              <label className="block text-xs text-muted">أو ارفع ملف الإثبات<input type="file" name="evidence" className="mt-1 block text-xs" accept="image/*,.pdf" /></label>
              <Submit className="btn-primary w-full">إضافة</Submit>
            </ActionForm>
          </Card>
          <div className="space-y-3 lg:col-span-2">{achs.length === 0 ? <Empty title="سجلك فارغ" hint="وثّق جوائزك ومشاركاتك في المسابقات" icon="Medal" /> : achs.map((a) => (
            <div key={a.id} className="card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{a.title}</span><div className="flex gap-1.5"><Badge tone="blue">{ACH_KIND[a.kind]}</Badge><Badge tone={statusTone(a.status)}>{ACH_STATUS[a.status]}</Badge></div></div>
              {a.description && <p className="mt-1 text-sm text-muted">{a.description}</p>}<div className="mt-1 text-xs text-muted">{fmtDate(a.achievedAt)} {a.evidenceUrl && <a href={a.evidenceUrl} target="_blank" rel="noopener noreferrer" className="text-brand-600">· الإثبات</a>}</div></div>))}</div>
        </div>
      )}
      {tab === "points" && (history.length === 0 ? <Empty title="لا توجد نقاط بعد" icon="Sparkles" /> : (
        <div className="card divide-y divide-line">{history.map((h) => <div key={h.id} className="flex items-center justify-between p-3 text-sm"><span>{h.reason}</span><span className="flex items-center gap-3"><span className="text-xs text-muted">{fmtDate(h.createdAt)}</span><span className={`font-bold tabular-nums ${h.points >= 0 ? "text-emerald-600" : "text-red-600"}`}>{h.points > 0 ? "+" : ""}{h.points}</span></span></div>)}</div>
      ))}
      {tab === "board" && (
        <Card title="لوحة المتصدرين" actions={<span className="text-xs text-muted">يمكنك إخفاء اسمك من «ملفي الشخصي»</span>}>
          {board.length === 0 ? <p className="text-sm text-muted">لا توجد بيانات بعد</p> : <ol className="space-y-2">{board.map((b, i) => (
            <li key={b.userId} className={`flex items-center gap-3 rounded-xl p-2.5 ${b.userId === user.id ? "bg-brand-50 dark:bg-brand-500/10" : ""}`}>
              <span className={`grid size-8 place-items-center rounded-full text-sm font-bold ${i < 3 ? "bg-accent text-navy-900" : "bg-surface-2"}`}>{i + 1}</span>
              <Avatar name={b.name} src={b.avatar} size={34} /><span className="flex-1 text-sm font-medium">{b.name.split(" ").slice(0, 2).join(" ")}</span><span className="font-bold tabular-nums">{b.points}</span></li>))}</ol>}
        </Card>
      )}
    </div>
  );
}
