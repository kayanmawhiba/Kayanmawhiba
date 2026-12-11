"use client";
import type { InferSelectModel } from "drizzle-orm";
import type { formFields } from "@/server/db/schema";

type Field = InferSelectModel<typeof formFields>;
export type InterestOpt = { id: string; name: string; category: string | null };

export function DynamicField({ f, interests, onChange, defaultValue }: { f: Field; interests: InterestOpt[]; onChange?: (v: string) => void; defaultValue?: unknown }) {
  const common = { name: f.key, required: f.required, className: "input", onChange: (e: { target: { value: string } }) => onChange?.(e.target.value) };
  const dv = defaultValue as string | undefined;
  let control: React.ReactNode;
  switch (f.type) {
    case "textarea": control = <textarea {...common} rows={3} defaultValue={dv} />; break;
    case "select": control = (
      <select {...common} defaultValue={dv ?? ""}><option value="" disabled>اختر...</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
    ); break;
    case "radio": control = (
      <div className="flex flex-wrap gap-2">
        {f.options.map((o) => (
          <label key={o} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 dark:has-[:checked]:bg-brand-500/10">
            <input type="radio" name={f.key} value={o} required={f.required} defaultChecked={dv === o} onChange={(e) => onChange?.(e.target.value)} className="accent-brand-600" />{o}
          </label>
        ))}
      </div>
    ); break;
    case "multiselect": control = (
      <div className="flex flex-wrap gap-2">
        {f.options.map((o) => (
          <label key={o} className="cursor-pointer rounded-full border border-line px-3.5 py-1.5 text-sm has-[:checked]:border-teal-brand has-[:checked]:bg-teal-brand has-[:checked]:text-white">
            <input type="checkbox" name={f.key} value={o} className="sr-only" />{o}
          </label>
        ))}
      </div>
    ); break;
    case "interests": control = (
      <div className="flex flex-wrap gap-2">
        {interests.map((o) => (
          <label key={o.id} className="cursor-pointer rounded-full border border-line px-3.5 py-1.5 text-sm transition has-[:checked]:border-teal-brand has-[:checked]:bg-teal-brand has-[:checked]:text-white">
            <input type="checkbox" name={f.key} value={o.id} className="sr-only" />{o.name}
          </label>
        ))}
      </div>
    ); break;
    case "checkbox": control = (
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={f.key} required={f.required} className="size-4 accent-brand-600" />{f.helpText ?? f.label}</label>
    ); break;
    default: control = (
      <input {...common} type={f.type === "tel" ? "tel" : f.type === "email" ? "email" : f.type === "date" ? "date" : f.type === "number" ? "number" : "text"}
        dir={f.type === "email" || f.type === "tel" ? "ltr" : undefined} defaultValue={dv}
        max={f.type === "date" ? new Date().toISOString().slice(0, 10) : undefined} />
    );
  }
  return (
    <div className={f.type === "textarea" || f.type === "interests" || f.type === "multiselect" ? "sm:col-span-2" : ""}>
      {f.type !== "checkbox" && <span className="label">{f.label}{f.required && <span className="text-red-500"> *</span>}</span>}
      {control}
      {f.helpText && f.type !== "checkbox" && <span className="mt-1 block text-xs text-muted">{f.helpText}</span>}
    </div>
  );
}
