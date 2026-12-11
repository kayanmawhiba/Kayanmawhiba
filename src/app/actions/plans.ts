"use server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { run, authed, str, req, int, bool, type ActionState } from "@/server/action";
import { AppError } from "@/server/services/applications";
import { ForbiddenError } from "@/server/rbac";
import { scopeCtx } from "@/server/services/community";
import { rollupProgress, setPrimaryGroup } from "@/server/services/structure";
import { audit } from "@/server/audit";
import { notify } from "@/server/services/notifications";

const KINDS = ["initiative", "activity", "project", "output", "milestone"];
const ITEM_ST = ["planned", "in_progress", "done", "blocked"];
const PLAN_ST = ["draft", "active", "completed"];
const date = (fd: FormData, k: string) => { const v = str(fd, k); if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new AppError("تاريخ غير صحيح"); return v ?? null; };

/** يتحقق من صلاحية إدارة خطط المجموعة (مشرفها أو الإدارة) */
async function canManage(specializationId: string) {
  const { user, access } = await authed();
  if (!access.can("plans.manage", await scopeCtx("specialization", specializationId))) throw new ForbiddenError("لا تملك صلاحية إدارة خطة هذه المجموعة");
  return user;
}
async function planSpec(planId: string) {
  const [p] = await db.select().from(schema.groupPlans).where(eq(schema.groupPlans.id, planId));
  if (!p) throw new AppError("الخطة غير موجودة");
  return p;
}

export async function savePlan(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(fd, "id");
    const specializationId = id ? (await planSpec(id)).specializationId : req(fd, "specializationId", "المجموعة");
    const user = await canManage(specializationId);
    const status = str(fd, "status") ?? "draft";
    if (!PLAN_ST.includes(status)) throw new AppError("حالة غير صحيحة");
    const data = { title: req(fd, "title", "عنوان الخطة"), goal: str(fd, "goal"), startDate: date(fd, "startDate"), endDate: date(fd, "endDate"), status, visibleToMembers: bool(fd, "visibleToMembers"), updatedAt: new Date() };
    if (data.startDate && data.endDate && data.endDate < data.startDate) throw new AppError("تاريخ النهاية قبل تاريخ البداية");
    if (id) await db.update(schema.groupPlans).set(data).where(eq(schema.groupPlans.id, id));
    else await db.insert(schema.groupPlans).values({ ...data, specializationId, createdBy: user.id });
    await audit(user.id, id ? "plan.update" : "plan.create", "specialization", specializationId, { title: data.title });
    return { message: id ? "تم تحديث الخطة" : "أُنشئت الخطة" };
  }, ["/app", "/admin", "/club"]);
}

export async function deletePlan(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const p = await planSpec(req(fd, "id", "الخطة"));
    const user = await canManage(p.specializationId);
    await db.delete(schema.groupPlans).where(eq(schema.groupPlans.id, p.id));
    await audit(user.id, "plan.delete", "specialization", p.specializationId, { title: p.title });
    return { message: "حُذفت الخطة" };
  }, ["/app", "/admin", "/club"]);
}

export async function savePlanItem(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(fd, "id");
    const planId = id ? (await db.select().from(schema.planItems).where(eq(schema.planItems.id, id)))[0]?.planId : req(fd, "planId", "الخطة");
    if (!planId) throw new AppError("البند غير موجود");
    const plan = await planSpec(planId);
    const user = await canManage(plan.specializationId);
    const kind = str(fd, "kind") ?? "activity", status = str(fd, "status") ?? "planned";
    if (!KINDS.includes(kind) || !ITEM_ST.includes(status)) throw new AppError("نوع أو حالة غير صحيحة");
    const progress = Math.max(0, Math.min(100, int(fd, "progress") ?? (status === "done" ? 100 : 0)));
    const parentId = str(fd, "parentId");
    if (parentId) {
      const [par] = await db.select().from(schema.planItems).where(and(eq(schema.planItems.id, parentId), eq(schema.planItems.planId, planId)));
      if (!par || par.id === id) throw new AppError("البند الرئيسي غير صحيح");
    }
    const ownerUserId = str(fd, "ownerUserId");
    const data = {
      kind, status, progress: status === "done" ? 100 : progress, parentId, ownerUserId,
      title: req(fd, "title", "العنوان"), description: str(fd, "description"), kpi: str(fd, "kpi"),
      startDate: date(fd, "startDate"), endDate: date(fd, "endDate"), eventId: str(fd, "eventId"), sortOrder: int(fd, "sortOrder") ?? 0, updatedAt: new Date(),
    };
    if (data.startDate && data.endDate && data.endDate < data.startDate) throw new AppError("تاريخ النهاية قبل تاريخ البداية");
    let prevOwner: string | null = null;
    if (id) { prevOwner = (await db.select({ o: schema.planItems.ownerUserId }).from(schema.planItems).where(eq(schema.planItems.id, id)))[0]?.o ?? null; await db.update(schema.planItems).set(data).where(eq(schema.planItems.id, id)); }
    else await db.insert(schema.planItems).values({ ...data, planId });
    await rollupProgress(planId);
    if (ownerUserId && ownerUserId !== prevOwner && ownerUserId !== user.id) await notify([ownerUserId], { title: "أُسند إليك بند في خطة المجموعة", body: data.title, link: `/app/specializations/${plan.specializationId}?tab=plan`, kind: "task" });
    return { message: id ? "تم تحديث البند" : "أُضيف البند إلى الخطة" };
  }, ["/app", "/admin", "/club"]);
}

export async function deletePlanItem(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const [it] = await db.select().from(schema.planItems).where(eq(schema.planItems.id, req(fd, "id", "البند")));
    if (!it) throw new AppError("البند غير موجود");
    const plan = await planSpec(it.planId);
    await canManage(plan.specializationId);
    await db.delete(schema.planItems).where(eq(schema.planItems.id, it.id));
    await rollupProgress(plan.id);
    return { message: "حُذف البند" };
  }, ["/app", "/admin", "/club"]);
}

/** المسؤول عن البند يحدّث تقدمه وحالته فقط */
export async function updateMyPlanItem(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user, access } = await authed();
    const [it] = await db.select().from(schema.planItems).where(eq(schema.planItems.id, req(fd, "id", "البند")));
    if (!it) throw new AppError("البند غير موجود");
    const plan = await planSpec(it.planId);
    const manager = access.can("plans.manage", await scopeCtx("specialization", plan.specializationId));
    if (it.ownerUserId !== user.id && !manager) throw new ForbiddenError("يمكن للمسؤول عن البند فقط تحديث تقدمه");
    const status = str(fd, "status") ?? it.status;
    if (!ITEM_ST.includes(status)) throw new AppError("حالة غير صحيحة");
    const progress = status === "done" ? 100 : Math.max(0, Math.min(100, int(fd, "progress") ?? it.progress));
    await db.update(schema.planItems).set({ status, progress, updatedAt: new Date() }).where(eq(schema.planItems.id, it.id));
    await rollupProgress(plan.id);
    return { message: "تم تحديث التقدم" };
  }, ["/app", "/admin", "/club"]);
}

export async function makePrimaryGroup(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await authed();
    await setPrimaryGroup(user.id, req(fd, "specializationId", "المجموعة"));
    return { message: "أصبحت مجموعتك الرئيسية" };
  }, "/app");
}
