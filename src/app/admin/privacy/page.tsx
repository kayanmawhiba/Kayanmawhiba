import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Badge, Empty, PageHeader, statusTone } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { handleDataRequest } from "@/app/actions/admin/people";
import { DATA_REQ_STATUS, DATA_REQ_TYPE } from "@/lib/labels";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "طلبات البيانات الشخصية" };

export default async function PrivacyAdmin() {
  await requirePermission("privacy.manage");
  const rows = await db.select({ r: schema.dataRequests, name: schema.users.fullName, email: schema.users.email }).from(schema.dataRequests)
    .innerJoin(schema.users, eq(schema.users.id, schema.dataRequests.userId))
    .orderBy(sql`${schema.dataRequests.status} in ('open','in_progress') desc`, desc(schema.dataRequests.createdAt)).limit(200);
  return (
    <div>
      <PageHeader title="طلبات البيانات الشخصية" subtitle="معالجة طلبات الوصول والتصحيح والحذف وفق نظام حماية البيانات الشخصية" />
      {rows.length === 0 ? <Empty title="لا توجد طلبات" icon="Lock" /> : (
        <div className="space-y-3">{rows.map(({ r, name, email }) => {
          const open = r.status === "open" || r.status === "in_progress";
          return (
            <div key={r.id} className="card p-4">
              <div className="flex flex-wrap items-center gap-2"><Link href={`/admin/members/${r.userId}`} className="font-semibold hover:underline">{name}</Link><span className="text-xs text-muted" dir="ltr">{email}</span>
                <Badge tone={r.type === "delete" ? "red" : "blue"}>{DATA_REQ_TYPE[r.type]}</Badge><Badge tone={statusTone(r.status)}>{DATA_REQ_STATUS[r.status]}</Badge><span className="ms-auto text-xs text-muted">{fmtDateTime(r.createdAt)}</span></div>
              {r.details && <p className="mt-2 text-sm">{r.details}</p>}
              {r.type === "export" && <a href={`/api/v1/privacy/export/${r.userId}`} className="btn-outline btn-sm mt-2">تنزيل نسخة البيانات (JSON)</a>}
              {r.resolutionNote && <p className="mt-2 text-sm text-muted">ملاحظة المعالجة: {r.resolutionNote}</p>}
              {open && (
                <ActionForm action={handleDataRequest} className="mt-3 flex flex-wrap items-end gap-2" confirm={r.type === "delete" ? "سيتم تنفيذ الإجراء المحدد. متابعة؟" : undefined}>
                  <input type="hidden" name="id" value={r.id} />
                  <select name="status" defaultValue={r.status === "open" ? "in_progress" : "completed"} className="input w-auto"><option value="in_progress">قيد المعالجة</option><option value="completed">مكتمل</option><option value="rejected">مرفوض</option></select>
                  <input name="note" placeholder="ملاحظة للعضو (اختياري)" className="input min-w-60 flex-1" />
                  {r.type === "delete" && <label className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300"><input type="checkbox" name="anonymize" className="accent-red-600" />إخفاء هوية الحساب ومسح بياناته الشخصية عند الإكمال (لا يمكن التراجع)</label>}
                  <Submit className="btn-primary btn-sm">تحديث</Submit>
                </ActionForm>)}
            </div>);
        })}</div>)}
    </div>
  );
}
