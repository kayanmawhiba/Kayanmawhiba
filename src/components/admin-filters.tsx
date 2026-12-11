import { Filter } from "lucide-react";

/** شريط تصفية موحد (نموذج GET) أعلى المؤشرات والتقارير */
export function FilterBar({ clubs, specs, sp, extra }: { clubs: { id: string; name: string }[]; specs: { id: string; name: string; clubId: string }[]; sp: Record<string, string | undefined>; extra?: React.ReactNode }) {
  return (
    <form className="card mb-6 flex flex-wrap items-end gap-3 p-4">
      <label className="min-w-40 flex-1"><span className="label text-xs">النادي / المجتمع</span>
        <select name="club" defaultValue={sp.club ?? ""} className="input"><option value="">الكل</option>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="min-w-40 flex-1"><span className="label text-xs">مجموعة الاهتمام</span>
        <select name="spec" defaultValue={sp.spec ?? ""} className="input"><option value="">الكل</option>{specs.filter((s) => !sp.club || s.clubId === sp.club).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label><span className="label text-xs">الفترة</span>
        <select name="range" defaultValue={sp.range ?? "90"} className="input"><option value="7">آخر 7 أيام</option><option value="30">آخر 30 يوماً</option><option value="90">آخر 90 يوماً</option><option value="365">آخر سنة</option></select></label>
      <label><span className="label text-xs">من</span><input type="date" name="from" defaultValue={sp.from} className="input" /></label>
      <label><span className="label text-xs">إلى</span><input type="date" name="to" defaultValue={sp.to} className="input" /></label>
      {extra}
      <button className="btn-primary"><Filter className="size-4" />تطبيق</button>
    </form>
  );
}
