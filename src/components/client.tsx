"use client";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertCircle, Loader2, Moon, Sun, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/server/action";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** نموذج موحد مرتبط بإجراء خادم: حالة تحميل، رسائل نجاح/خطأ، وإعادة توجيه اختيارية */
export function ActionForm({ action, children, className, resetOnSuccess, inlineMsg = true, confirm, id }: {
  action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean; inlineMsg?: boolean; confirm?: string; id?: string;
}) {
  const [state, run] = useActionState(action, {} as ActionState);
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
    if (state.redirect) router.push(state.redirect);
  }, [state, resetOnSuccess, router]);
  return (
    <form ref={ref} id={id} action={run} className={className}
      onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {children}
      {inlineMsg && <FormMessage state={state} />}
    </form>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state.error && !state.message) return null;
  return (
    <div role={state.error ? "alert" : "status"} className={cn("mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm animate-fade-up",
      state.error ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300" : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300")}>
      {state.error ? <AlertCircle className="mt-0.5 size-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
      <span>{state.error ?? state.message}</span>
    </div>
  );
}

export function Submit({ children, className = "btn-primary", pendingText = "جارٍ الحفظ...", name, value, style }: { children: ReactNode; className?: string; pendingText?: string; name?: string; value?: string; style?: React.CSSProperties }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={className} style={style} aria-busy={pending}>
      {pending ? <><Loader2 className="size-4 animate-spin" />{pendingText}</> : children}
    </button>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button type="button" aria-label="تبديل الوضع الليلي" className="btn-ghost size-10 !p-0 rounded-full"
      onClick={() => {
        const next = !dark; setDark(next);
        document.documentElement.classList.toggle("dark", next);
        localStorage.setItem("theme", next ? "dark" : "light");
      }}>
      {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}

export function MobileDrawer({ children, label = "القائمة", panelClass = "bg-surface", closeClass = "btn-ghost", triggerClass = "btn-ghost" }: { children: ReactNode; label?: string; panelClass?: string; closeClass?: string; triggerClass?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={label} className={cn(triggerClass, "size-10 !p-0 rounded-full lg:hidden")} onClick={() => setOpen(true)}><Menu className="size-5" /></button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm" />
          <aside className={cn("absolute inset-y-0 right-0 w-72 overflow-y-auto p-4 shadow-2xl animate-fade-up", panelClass)} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); else e.stopPropagation(); }}>
            <button type="button" aria-label="إغلاق" className={cn(closeClass, "mb-2 size-9 !p-0 rounded-full")} onClick={() => setOpen(false)}><X className="size-5" /></button>
            {children}
          </aside>
        </div>
      )}
    </>
  );
}

/** محرر قائمة ديناميكية (روابط، مواد مرفقة...) يُرسل كـ JSON في حقل مخفي */
export function ListEditor({ name, initial, fields }: { name: string; initial: Record<string, string>[]; fields: { key: string; label: string; type?: string }[] }) {
  const [rows, setRows] = useState(initial);
  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={JSON.stringify(rows.filter((r) => Object.values(r).some(Boolean)))} />
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          {fields.map((f) => (
            <input key={f.key} className="input" placeholder={f.label} type={f.type ?? "text"} value={r[f.key] ?? ""}
              onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, [f.key]: e.target.value } : x)))} />
          ))}
          <button type="button" className="btn-outline !px-3" aria-label="حذف" onClick={() => setRows(rows.filter((_, j) => j !== i))}><X className="size-4" /></button>
        </div>
      ))}
      <button type="button" className="btn-outline btn-sm" onClick={() => setRows([...rows, {}])}>+ إضافة</button>
    </div>
  );
}

/** تحديد الكل في قائمة مربعات */
export function CheckAll({ target, label = "تحديد الكل" }: { target: string; label?: string }) {
  return (
    <button type="button" className="btn-outline btn-sm" onClick={() => {
      document.querySelectorAll<HTMLInputElement>(`input[data-group="${target}"]`).forEach((c) => (c.checked = true));
    }}>{label}</button>
  );
}

export function AutoSubmitSelect({ name, defaultValue, options, className }: { name: string; defaultValue?: string; options: { value: string; label: string }[]; className?: string }) {
  return (
    <select name={name} defaultValue={defaultValue} className={cn("input", className)} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** قائمة منسدلة موحدة لاختيار النطاق (المنصة/نادٍ/مجال/مجموعة) تكتب الحقلين scopeType و scopeId */
export function ScopeSelect({ lists, allowPlatform, defaultValue }: { lists: { clubs: { id: string; name: string }[]; specs: { id: string; name: string }[]; groups: { id: string; name: string }[] }; allowPlatform: boolean; defaultValue?: string }) {
  const first = allowPlatform ? "platform:" : lists.clubs[0] ? `club:${lists.clubs[0].id}` : lists.specs[0] ? `specialization:${lists.specs[0].id}` : lists.groups[0] ? `group:${lists.groups[0].id}` : "platform:";
  const [v, setV] = useState(defaultValue ?? first);
  const [t, id] = v.split(":");
  return (
    <>
      <select value={v} onChange={(e) => setV(e.target.value)} className="input">
        {allowPlatform && <option value="platform:">المنصة كاملة (جميع الأعضاء)</option>}
        {lists.clubs.length > 0 && <optgroup label="المجتمعات">{lists.clubs.map((c) => <option key={c.id} value={`club:${c.id}`}>{c.name}</option>)}</optgroup>}
        {lists.specs.length > 0 && <optgroup label="مجموعات الاهتمام">{lists.specs.map((c) => <option key={c.id} value={`specialization:${c.id}`}>{c.name}</option>)}</optgroup>}
        {lists.groups.length > 0 && <optgroup label="المجموعات">{lists.groups.map((c) => <option key={c.id} value={`group:${c.id}`}>{c.name}</option>)}</optgroup>}
      </select>
      <input type="hidden" name="scopeType" value={t} />
      <input type="hidden" name="scopeId" value={id ?? ""} />
    </>
  );
}

/** يحدد خيار الراديو نفسه لكل عناصر مجموعة (مثل: تحديد الجميع حاضرين) */
export function MarkAll({ group, value, label }: { group: string; value: string; label: string }) {
  return (
    <button type="button" className="btn-outline btn-sm" onClick={() => {
      document.querySelectorAll<HTMLInputElement>(`input[type="radio"][data-group="${group}"][value="${value}"]`).forEach((r) => (r.checked = true));
    }}>{label}</button>
  );
}

/** مفتاح الوضع الليلي/النهاري بشكل كبسولة (واجهة العضو) */
export function ThemeSwitch({ onDark = false }: { onDark?: boolean }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label="تبديل الوضع الليلي"
      className={cn("relative flex h-9 w-[4.5rem] shrink-0 items-center justify-between rounded-full border px-2 transition", onDark ? "border-white/20 bg-white/10" : "border-line bg-surface-2")}
      onClick={() => {
        const next = !dark; setDark(next);
        document.documentElement.classList.toggle("dark", next);
        localStorage.setItem("theme", next ? "dark" : "light");
      }}>
      <Sun className={cn("relative z-10 size-4 transition", dark ? (onDark ? "text-white/60" : "text-muted") : "text-k-orange")} />
      <Moon className={cn("relative z-10 size-4 transition", dark ? "text-white" : onDark ? "text-white/60" : "text-muted")} />
      <span className={cn("absolute top-1 size-7 rounded-full shadow transition-all duration-300", dark ? "left-1 bg-k-navy" : "left-[calc(100%-2rem)] bg-white")} />
    </button>
  );
}
