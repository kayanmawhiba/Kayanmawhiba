import { ActionForm, Submit } from "@/components/client";
import { saveLookup, deleteLookup } from "@/app/actions/admin/config";

export type Col = { key: string; label: string; type?: "text" | "number" | "color" | "bool" | "select"; options?: [string, string][]; width?: string; dir?: "ltr" };

/** جدول قابل للتحرير السطري لأي قائمة ديناميكية (الاهتمامات، الأنواع، الفئات العمرية، قواعد النقاط...) */
export function LookupTable({ entity, cols, rows }: { entity: string; cols: Col[]; rows: Record<string, unknown>[] }) {
  const input = (c: Col, v: unknown, form: string) => {
    const common = { name: c.key, form, className: "input !py-1.5 text-sm", dir: c.dir };
    if (c.type === "bool") return <input type="checkbox" name={c.key} form={form} defaultChecked={v === undefined ? true : !!v} className="size-4 accent-brand-600" />;
    if (c.type === "select") return <select {...common} defaultValue={(v as string) ?? c.options?.[0]?.[0]}>{c.options?.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
    return <input {...common} type={c.type === "number" ? "number" : c.type === "color" ? "color" : "text"} defaultValue={(v as string) ?? (c.type === "color" ? "#0E7490" : "")} style={c.type === "color" ? { width: 56, padding: 2, height: 34 } : undefined} />;
  };
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead><tr>{cols.map((c) => <th key={c.key} style={{ width: c.width }}>{c.label}</th>)}<th className="w-36"></th></tr></thead>
        <tbody>
          {rows.map((r) => { const fid = `f-${entity}-${r.id}`; return (
            <tr key={String(r.id)}>
              {cols.map((c) => <td key={c.key}>{input(c, r[c.key], fid)}</td>)}
              <td><div className="flex gap-1">
                <ActionForm id={fid} action={saveLookup} inlineMsg={false}><input type="hidden" name="entity" value={entity} /><input type="hidden" name="id" value={String(r.id)} /><Submit className="btn-outline btn-sm" pendingText="...">حفظ</Submit></ActionForm>
                <ActionForm action={deleteLookup} inlineMsg={false} confirm="حذف هذا العنصر؟"><input type="hidden" name="entity" value={entity} /><input type="hidden" name="id" value={String(r.id)} /><Submit className="btn-ghost btn-sm text-red-600" pendingText="...">حذف</Submit></ActionForm>
              </div></td>
            </tr>); })}
          <tr className="bg-surface-2/40">
            {cols.map((c) => <td key={c.key}>{input(c, undefined, `f-${entity}-new`)}</td>)}
            <td><ActionForm id={`f-${entity}-new`} action={saveLookup} resetOnSuccess><input type="hidden" name="entity" value={entity} /><Submit className="btn-primary btn-sm" pendingText="...">+ إضافة</Submit></ActionForm></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
