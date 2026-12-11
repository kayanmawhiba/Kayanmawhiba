"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { run, guard, str, req, int, bool, list, json, type ActionState } from "@/server/action";
import { AppError } from "@/server/services/applications";
import { setSetting, SETTING_DEFAULTS, type SettingKey } from "@/server/services/settings";
import { notify, usersInScope } from "@/server/services/notifications";
import { scopeCtx, type ScopeType } from "@/server/services/community";
import { ForbiddenError } from "@/server/rbac";
import { audit } from "@/server/audit";
import { awardPoints } from "@/server/services/gamification";
import type { Permission } from "@/server/permissions";

// ───────────── القوائم الديناميكية العامة ─────────────
/** خريطة الكيانات القابلة للإدارة من شاشة واحدة، مع الأعمدة المسموح تعديلها فقط */
const LOOKUPS = {
  interests: { table: schema.interests, perm: "settings.manage", cols: { name: "s", category: "s", icon: "s", active: "b", sortOrder: "i" } },
  ageGroups: { table: schema.ageGroups, perm: "settings.manage", cols: { name: "s", minAge: "i", maxAge: "i", active: "b", sortOrder: "i" } },
  eventTypes: { table: schema.eventTypes, perm: "settings.manage", cols: { name: "s", icon: "s", color: "s", defaultStructure: "s", active: "b", sortOrder: "i" } },
  componentTypes: { table: schema.componentTypes, perm: "settings.manage", cols: { name: "s", icon: "s", active: "b", sortOrder: "i" } },
  pointRules: { table: schema.pointRules, perm: "gamification.manage", cols: { name: "s", action: "s", points: "i", dailyCap: "i", active: "b" } },
  levels: { table: schema.levels, perm: "gamification.manage", cols: { name: "s", minPoints: "i", color: "s" } },
} as const;
type LookupKey = keyof typeof LOOKUPS;

export async function saveLookup(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const entity = req(fd, "entity", "النوع") as LookupKey;
    const def = LOOKUPS[entity];
    if (!def) throw new AppError("نوع غير معروف");
    const { user } = await guard(def.perm as Permission);
    const data: Record<string, unknown> = {};
    for (const [col, t] of Object.entries(def.cols)) data[col] = t === "b" ? bool(fd, col) : t === "i" ? int(fd, col) : str(fd, col);
    if ("name" in def.cols && !data.name) throw new AppError("الاسم مطلوب");
    if ("sortOrder" in data && data.sortOrder == null) data.sortOrder = 0;
    // الأعمدة غير القابلة للفراغ تأخذ قيمتها الافتراضية إذا تُركت فارغة
    const NULLABLE = new Set(["category", "dailyCap", "minAge", "maxAge"]);
    for (const k of Object.keys(data)) if (data[k] == null && !NULLABLE.has(k)) delete data[k];
    if (entity === "pointRules" && data.points == null) data.points = 0;
    if (entity === "levels" && data.minPoints == null) throw new AppError("حدد الحد الأدنى للنقاط");
    const id = str(fd, "id");
    const table = def.table as typeof schema.interests;
    if (id) await db.update(table).set(data).where(eq(table.id, id));
    else await db.insert(table).values(data as typeof schema.interests.$inferInsert);
    await audit(user.id, `${entity}.${id ? "update" : "create"}`, entity, id, data);
    return { message: "تم الحفظ" };
  }, "/admin");
}

export async function deleteLookup(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const entity = req(fd, "entity", "النوع") as LookupKey;
    const def = LOOKUPS[entity];
    if (!def) throw new AppError("نوع غير معروف");
    const { user } = await guard(def.perm as Permission);
    const table = def.table as typeof schema.interests;
    await db.delete(table).where(eq(table.id, req(fd, "id", "المعرف")));
    await audit(user.id, `${entity}.delete`, entity, str(fd, "id"));
    return { message: "تم الحذف" };
  }, "/admin");
}

// ───────────── الإعدادات العامة ─────────────
export async function saveSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("settings.manage");
    const changed: string[] = [];
    for (const k of list(fd, "__keys") as SettingKey[]) {
      if (!(k in SETTING_DEFAULTS)) continue;
      const def = SETTING_DEFAULTS[k];
      const v = typeof def === "boolean" ? bool(fd, k) : typeof def === "number" ? Number(str(fd, k) ?? def) : str(fd, k) ?? "";
      if (typeof def === "number" && !Number.isFinite(v as number)) throw new AppError("قيمة رقمية غير صحيحة");
      await setSetting(k, v); changed.push(k);
    }
    await audit(user.id, "settings.update", "settings", null, { keys: changed });
    return { message: "تم حفظ الإعدادات" };
  }, "/");
}

// ───────────── حالات الطلبات ─────────────
export async function saveAppStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("settings.manage");
    const existing = str(fd, "existingKey");
    const data = { name: req(fd, "name", "الاسم"), color: str(fd, "color") ?? "#64748B", outcome: str(fd, "outcome") ?? "pending", defaultClubId: str(fd, "defaultClubId"), active: bool(fd, "active"), sortOrder: int(fd, "sortOrder") ?? 0, isInitial: bool(fd, "isInitial") };
    if (data.outcome === "accept" && !data.defaultClubId) { /* يمكن تحديد الجهة عند القرار */ }
    if (data.isInitial) await db.update(schema.applicationStatuses).set({ isInitial: false });
    if (existing) await db.update(schema.applicationStatuses).set(data).where(eq(schema.applicationStatuses.key, existing));
    else {
      const key = (str(fd, "key") ?? "").replace(/[^a-z0-9_]/gi, "_").toLowerCase() || "status_" + Date.now().toString(36);
      await db.insert(schema.applicationStatuses).values({ ...data, key });
    }
    const [hasInitial] = await db.select().from(schema.applicationStatuses).where(eq(schema.applicationStatuses.isInitial, true));
    if (!hasInitial) throw new AppError("يجب تحديد حالة ابتدائية واحدة");
    await audit(user.id, "app_status.save", "application_status", existing ?? str(fd, "key"));
    return { message: "تم حفظ الحالة" };
  }, "/admin");
}

export async function deleteAppStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("settings.manage");
    const key = req(fd, "key", "الحالة");
    const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.membershipApplications).where(eq(schema.membershipApplications.statusKey, key));
    if ((c?.c ?? 0) > 0) throw new AppError("الحالة مستخدمة في طلبات قائمة؛ يمكنك إيقافها بدلاً من حذفها");
    await db.delete(schema.applicationStatuses).where(eq(schema.applicationStatuses.key, key));
    await audit(user.id, "app_status.delete", "application_status", key);
    return { message: "تم الحذف" };
  }, "/admin");
}

// ───────────── حقول النموذج الديناميكي ─────────────
export async function saveFormField(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("settings.manage");
    const id = str(fd, "id");
    const options = (str(fd, "options") ?? "").split(/\n|،|,/).map((s) => s.trim()).filter(Boolean);
    const data = { label: req(fd, "label", "التسمية"), helpText: str(fd, "helpText"), required: bool(fd, "required"), section: str(fd, "section") ?? "عام", active: bool(fd, "active"), sortOrder: int(fd, "sortOrder") ?? 0, options };
    if (id) {
      const [f] = await db.select().from(schema.formFields).where(eq(schema.formFields.id, id));
      // نوع الحقول الأساسية ثابت لأنها مرتبطة بأعمدة الملف الشخصي
      await db.update(schema.formFields).set(f?.isCore ? data : { ...data, type: req(fd, "type", "النوع") }).where(eq(schema.formFields.id, id));
    } else {
      const key = "f_" + (str(fd, "key") ?? Date.now().toString(36)).replace(/[^a-z0-9_]/gi, "_").toLowerCase();
      await db.insert(schema.formFields).values({ ...data, key, type: req(fd, "type", "النوع"), formKey: "application" });
    }
    await audit(user.id, "form_field.save", "form_field", id);
    return { message: "تم حفظ الحقل" };
  }, "/admin");
}

export async function deleteFormField(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("settings.manage");
    const [f] = await db.select().from(schema.formFields).where(eq(schema.formFields.id, req(fd, "id", "الحقل")));
    if (f?.isCore) throw new AppError("الحقول الأساسية لا تُحذف، يمكنك إخفاؤها");
    await db.delete(schema.formFields).where(eq(schema.formFields.id, f.id));
    await audit(user.id, "form_field.delete", "form_field", f.id);
    return { message: "تم حذف الحقل" };
  }, "/admin");
}

// ───────────── الاختبارات التشخيصية ─────────────
export async function saveTest(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("diagnostics.manage");
    const id = str(fd, "id");
    const data = { title: req(fd, "title", "العنوان"), description: str(fd, "description"), instructions: str(fd, "instructions"), active: bool(fd, "active"), isDefault: bool(fd, "isDefault"), showResultToMember: bool(fd, "showResultToMember") };
    if (data.isDefault) await db.update(schema.diagnosticTests).set({ isDefault: false });
    let testId = id;
    if (id) await db.update(schema.diagnosticTests).set(data).where(eq(schema.diagnosticTests.id, id));
    else testId = (await db.insert(schema.diagnosticTests).values(data).returning())[0].id;
    await audit(user.id, "diagnostic_test.save", "diagnostic_test", testId);
    return { message: "تم حفظ الاختبار", redirect: id ? undefined : `/admin/diagnostics/${testId}` };
  }, "/admin");
}

export async function deleteTest(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("diagnostics.manage");
    const id = req(fd, "id", "الاختبار");
    const [c] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.diagnosticResults).where(eq(schema.diagnosticResults.testId, id));
    if ((c?.c ?? 0) > 0) throw new AppError("للاختبار نتائج محفوظة؛ يمكنك إيقافه بدلاً من حذفه");
    await db.delete(schema.diagnosticTests).where(eq(schema.diagnosticTests.id, id));
    await audit(user.id, "diagnostic_test.delete", "diagnostic_test", id);
    return { message: "تم الحذف", redirect: "/admin/diagnostics" };
  }, "/admin");
}

type QOption = { id?: string; text: string; weights: { interestId: string; weight: number }[] };

/** حفظ سؤال مع خياراته وأوزان التحليل (من محرر الأسئلة) */
export async function saveQuestion(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("diagnostics.manage");
    const testId = req(fd, "testId", "الاختبار"), id = str(fd, "id");
    const type = req(fd, "type", "نوع السؤال");
    if (!["mcq", "multi", "scale", "scenario"].includes(type)) throw new AppError("نوع غير صالح");
    const options = json<QOption[]>(fd, "options", []).filter((o) => o.text?.trim());
    const scaleWeights = json<{ interestId: string; weight: number }[]>(fd, "scaleWeights", []).filter((w) => w.interestId);
    if (type !== "scale" && options.length < 2) throw new AppError("أضف خيارين على الأقل");
    if (type === "scale" && !scaleWeights.length) throw new AppError("اربط سؤال التقييم الذاتي باهتمام واحد على الأقل");
    const q = { testId, type, text: req(fd, "text", "نص السؤال"), helpText: str(fd, "helpText"), scaleMax: Math.min(10, Math.max(2, int(fd, "scaleMax") ?? 5)), required: bool(fd, "required"), sortOrder: int(fd, "sortOrder") ?? 0 };
    await db.transaction(async (tx) => {
      let qid = id;
      if (id) {
        await tx.update(schema.diagnosticQuestions).set(q).where(eq(schema.diagnosticQuestions.id, id));
        await tx.delete(schema.diagnosticWeights).where(eq(schema.diagnosticWeights.questionId, id));
        const keep = options.map((o) => o.id).filter(Boolean) as string[];
        const old = await tx.select({ id: schema.diagnosticOptions.id }).from(schema.diagnosticOptions).where(eq(schema.diagnosticOptions.questionId, id));
        const drop = old.map((o) => o.id).filter((x) => !keep.includes(x) || type === "scale");
        if (drop.length) await tx.delete(schema.diagnosticOptions).where(inArray(schema.diagnosticOptions.id, drop));
      } else qid = (await tx.insert(schema.diagnosticQuestions).values(q).returning())[0].id;
      if (type === "scale") {
        if (scaleWeights.length) await tx.insert(schema.diagnosticWeights).values(scaleWeights.map((w) => ({ questionId: qid!, interestId: w.interestId, weight: Number(w.weight) || 1 })));
      } else {
        for (const [i, o] of options.entries()) {
          let oid = o.id;
          if (oid) await tx.update(schema.diagnosticOptions).set({ text: o.text, sortOrder: i }).where(eq(schema.diagnosticOptions.id, oid));
          else oid = (await tx.insert(schema.diagnosticOptions).values({ questionId: qid!, text: o.text, sortOrder: i }).returning())[0].id;
          const ws = (o.weights ?? []).filter((w) => w.interestId);
          if (ws.length) await tx.insert(schema.diagnosticWeights).values(ws.map((w) => ({ questionId: qid!, optionId: oid!, interestId: w.interestId, weight: Number(w.weight) || 0 })));
        }
      }
    });
    await audit(user.id, "diagnostic_question.save", "diagnostic_test", testId);
    return { message: "تم حفظ السؤال" };
  }, "/admin");
}

export async function deleteQuestion(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("diagnostics.manage");
    await db.delete(schema.diagnosticQuestions).where(eq(schema.diagnosticQuestions.id, req(fd, "id", "السؤال")));
    await audit(user.id, "diagnostic_question.delete", "diagnostic_question", str(fd, "id"));
    return { message: "تم حذف السؤال" };
  }, "/admin");
}

// ───────────── المحتوى والإعلانات والإشراف ─────────────
async function scopeGuard(perm: Permission, scopeType: ScopeType, scopeId: string | null) {
  const { user, access } = await guard(perm);
  if (scopeType === "platform" ? !access.isPlatform(perm) : !access.can(perm, await scopeCtx(scopeType, scopeId))) throw new ForbiddenError("لا تملك صلاحية على هذا النطاق");
  return { user, access };
}

export async function saveLibraryItem(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    // يقبل النطاق إما حقلين (scopeType/scopeId) أو حقلاً مركباً scope="type:id"
    const combo = str(fd, "scope")?.split(":");
    const scopeType = ((combo?.[0] ?? str(fd, "scopeType")) ?? "platform") as ScopeType;
    if (!["platform", "club", "specialization", "group"].includes(scopeType)) throw new AppError("نطاق غير صالح");
    const scopeId = scopeType === "platform" ? null : (combo?.[1] || req(fd, "scopeId", "النطاق"));
    const { user } = await scopeGuard("content.manage", scopeType, scopeId);
    const { saveUpload } = await import("@/server/uploads");
    const file = await saveUpload(fd.get("file") as File | null);
    const url = file?.url ?? str(fd, "url");
    if (!url) throw new AppError("أضف رابطاً أو ملفاً");
    if (!file && !/^https?:\/\//.test(url)) throw new AppError("الرابط يجب أن يبدأ بـ https://");
    const data = { title: req(fd, "title", "العنوان"), description: str(fd, "description"), type: file ? "file" : str(fd, "type") ?? "link", url, scopeType, scopeId };
    const id = str(fd, "id");
    if (id) await db.update(schema.libraryItems).set(data).where(eq(schema.libraryItems.id, id));
    else await db.insert(schema.libraryItems).values({ ...data, createdBy: user.id });
    await audit(user.id, "library.save", "library_item", id);
    return { message: "تم الحفظ" };
  }, "/admin");
}

export async function deleteLibraryItem(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const [i] = await db.select().from(schema.libraryItems).where(eq(schema.libraryItems.id, req(fd, "id", "العنصر")));
    if (!i) throw new AppError("غير موجود");
    const { user } = await scopeGuard("content.manage", i.scopeType as ScopeType, i.scopeId);
    await db.delete(schema.libraryItems).where(eq(schema.libraryItems.id, i.id));
    await audit(user.id, "library.delete", "library_item", i.id);
    return { message: "تم الحذف" };
  }, "/admin");
}

export async function sendAnnouncement(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    // يقبل النطاق إما حقلين (scopeType/scopeId) أو حقلاً مركباً scope="type:id"
    const combo = str(fd, "scope")?.split(":");
    const scopeType = ((combo?.[0] ?? str(fd, "scopeType")) ?? "platform") as ScopeType;
    if (!["platform", "club", "specialization", "group"].includes(scopeType)) throw new AppError("نطاق غير صالح");
    const scopeId = scopeType === "platform" ? null : (combo?.[1] || req(fd, "scopeId", "النطاق"));
    const { user } = await scopeGuard("announcements.manage", scopeType, scopeId);
    const title = req(fd, "title", "العنوان"), content = req(fd, "content", "النص");
    if (bool(fd, "post")) await db.insert(schema.posts).values({ authorId: user.id, scopeType, scopeId, kind: "announcement", title, content, pinned: bool(fd, "pinned") });
    let n = 0;
    if (bool(fd, "notify")) n = await notify(await usersInScope(scopeType, scopeId), { title, body: content.slice(0, 300), link: str(fd, "link") ?? "/app", kind: "announcement" });
    await audit(user.id, "announcement.send", scopeType, scopeId, { title, notified: n });
    return { message: `تم نشر الإعلان${n ? ` وإرسال ${n} إشعار` : ""}` };
  }, "/admin");
}

export async function moderatePost(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const [p] = await db.select().from(schema.posts).where(eq(schema.posts.id, req(fd, "postId", "المشاركة")));
    if (!p) throw new AppError("غير موجودة");
    const { user } = await scopeGuard("moderation.manage", p.scopeType as ScopeType, p.scopeId);
    const status = req(fd, "status", "الحالة");
    if (!["published", "hidden"].includes(status)) throw new AppError("حالة غير صالحة");
    await db.update(schema.posts).set({ status }).where(eq(schema.posts.id, p.id));
    if (status === "published" && p.status === "pending") {
      await notify([p.authorId], { title: "تم نشر مشاركتك بعد المراجعة", kind: "post" });
      await awardPoints(p.authorId, "post_created", { type: "post", id: p.id });
    }
    await db.update(schema.contentReports).set({ status: "resolved" }).where(and(eq(schema.contentReports.entityId, p.id), eq(schema.contentReports.status, "open")));
    await audit(user.id, "post.moderate", "post", p.id, { status });
    return { message: status === "published" ? "تم النشر" : "تم إخفاء المشاركة" };
  }, "/admin");
}

export async function dismissReport(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("moderation.manage");
    await db.update(schema.contentReports).set({ status: "dismissed" }).where(eq(schema.contentReports.id, req(fd, "id", "البلاغ")));
    await audit(user.id, "report.dismiss", "content_report", str(fd, "id"));
    return { message: "تم تجاهل البلاغ" };
  }, "/admin");
}

// ───────────── الشارات ─────────────
export async function saveBadge(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("gamification.manage");
    const id = str(fd, "id");
    const metric = str(fd, "metric") ?? "manual";
    const data = { name: req(fd, "name", "الاسم"), description: str(fd, "description"), icon: str(fd, "icon") ?? "award", color: str(fd, "color") ?? "#F59E0B", active: bool(fd, "active"), rule: metric === "manual" ? { metric } : { metric, min: int(fd, "min") ?? 1 } };
    if (id) await db.update(schema.badges).set(data).where(eq(schema.badges.id, id));
    else await db.insert(schema.badges).values(data);
    await audit(user.id, "badge.save", "badge", id);
    return { message: "تم حفظ الشارة" };
  }, "/admin");
}

export async function deleteBadge(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("gamification.manage");
    await db.delete(schema.badges).where(eq(schema.badges.id, req(fd, "id", "الشارة")));
    await audit(user.id, "badge.delete", "badge", str(fd, "id"));
    return { message: "تم الحذف" };
  }, "/admin");
}

/** ترتيب أقسام الصفحة الرئيسية للعضو وتفعيلها */
export async function saveHomeSections(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { user } = await guard("settings.manage");
    const { HOME_SECTIONS, HOME_SECTIONS_SETTING } = await import("@/lib/home-sections");
    const list = HOME_SECTIONS.map((s, i) => ({ key: s.key, enabled: bool(fd, `on_${s.key}`), order: int(fd, `order_${s.key}`) ?? i + 1 }))
      .sort((a, b) => a.order - b.order).map(({ key, enabled }) => ({ key, enabled }));
    await setSetting(HOME_SECTIONS_SETTING, list);
    await audit(user.id, "settings.home_sections", "setting", HOME_SECTIONS_SETTING, { list });
    return { message: "حُفظ ترتيب الصفحة الرئيسية" };
  }, ["/admin", "/app"]);
}
