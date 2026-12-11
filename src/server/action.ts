import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { AppError } from "./services/applications";
import { ForbiddenError, currentAccess, type Access } from "./rbac";
import type { SessionUser } from "./auth";
import type { Permission } from "./permissions";

export type ActionState = { ok?: boolean; error?: string; message?: string; redirect?: string };

/** غلاف موحد للإجراءات: يحوّل أخطاء الأعمال إلى رسائل واضحة ويحدّث الصفحة */
export async function run(fn: () => Promise<ActionState | void>, revalidate: string | string[] = "/"): Promise<ActionState> {
  try {
    const r = (await fn()) ?? {};
    const paths = Array.isArray(revalidate) ? revalidate : [revalidate];
    // مساحة مدير النادي تعرض البيانات نفسها التي تعدلها إجراءات الإدارة
    if (paths.includes("/admin") && !paths.includes("/club")) paths.push("/club");
    for (const p of paths) revalidatePath(p, "layout");
    return { ok: true, message: r.message ?? "تم الحفظ بنجاح", ...r };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof AppError || e instanceof ForbiddenError) return { error: e.message };
    if (e instanceof ZodError) return { error: e.issues.map((i) => i.message).join("، ") };
    console.error(e);
    const msg = String((e as { cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code ?? "");
    if (msg === "23505") return { error: "القيمة مكررة أو السجل موجود مسبقاً" };
    if (msg === "23503") return { error: "لا يمكن تنفيذ العملية لوجود بيانات مرتبطة" };
    return { error: "حدث خطأ غير متوقع، حاول مرة أخرى" };
  }
}

/** يتطلب مستخدماً مسجلاً */
export async function authed(): Promise<{ user: SessionUser; access: Access }> {
  const ctx = await currentAccess();
  if (!ctx) throw new ForbiddenError("يجب تسجيل الدخول");
  return ctx;
}

/** يتطلب صلاحية في نطاق محدد (أو على المنصة إن لم يُحدد) */
export async function guard(p: Permission, ctx?: Parameters<Access["can"]>[1]) {
  const a = await authed();
  if (ctx ? !a.access.can(p, ctx) : !a.access.any(p)) throw new ForbiddenError();
  return a;
}

// ─── أدوات قراءة FormData ───
export const str = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() !== "" ? v.trim() : null; };
export const req = (fd: FormData, k: string, label: string) => { const v = str(fd, k); if (!v) throw new AppError(`${label} مطلوب`); return v; };
export const int = (fd: FormData, k: string) => { const v = str(fd, k); if (v === null) return null; const n = Number(v); if (!Number.isFinite(n)) throw new AppError("قيمة رقمية غير صحيحة"); return Math.trunc(n); };
export const bool = (fd: FormData, k: string) => { const v = fd.get(k); return v === "on" || v === "true" || v === "1"; };
export const list = (fd: FormData, k: string) => fd.getAll(k).filter((v): v is string => typeof v === "string" && v !== "");
export const json = <T,>(fd: FormData, k: string, fallback: T): T => { const v = str(fd, k); if (!v) return fallback; try { return JSON.parse(v) as T; } catch { return fallback; } };
