import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { getSettings } from "@/server/services/settings";
import { fmtDate } from "@/lib/utils";
import { PrintButton } from "./print";

export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const access = await getAccess(user.id);
  const [c] = await db.select({ c: schema.certificates, name: schema.users.fullName }).from(schema.certificates).innerJoin(schema.users, eq(schema.users.id, schema.certificates.userId)).where(eq(schema.certificates.id, id));
  if (!c || (c.c.userId !== user.id && !access.any("gamification.manage"))) notFound();
  const s = await getSettings();
  return (
    <div>
      <div className="mb-4 flex justify-end print:hidden"><PrintButton /></div>
      <div className="mx-auto aspect-[1.414] max-w-4xl overflow-hidden rounded-2xl bg-white p-3 text-navy-900 shadow-xl print:shadow-none">
        <div className="relative flex h-full flex-col items-center justify-center rounded-xl border-[6px] border-double border-[#0B1F3A] p-10 text-center" style={{ background: "radial-gradient(circle at 20% 10%, #E0F2FE, transparent 40%), radial-gradient(circle at 90% 90%, #FEF3C7, transparent 40%)" }}>
          <div className="text-sm tracking-widest text-[#0E9FB0]">{s.org_name}</div>
          <div className="mt-1 text-lg font-semibold">{s.platform_name}</div>
          <h1 className="mt-6 text-4xl font-bold text-[#0B1F3A]">شهادة مشاركة</h1>
          <p className="mt-6 text-lg">تشهد الجمعية بأن</p>
          <p className="mt-2 text-3xl font-bold text-[#1D4ED8]">{c.name}</p>
          <p className="mt-4 text-lg">قد أتمّ بنجاح</p>
          <p className="mt-2 max-w-xl text-2xl font-semibold">{c.c.title}</p>
          {c.c.attendanceRate != null && <p className="mt-3 text-sm text-slate-600">بنسبة حضور {c.c.attendanceRate}%</p>}
          <div className="mt-auto flex w-full items-end justify-between pt-8 text-xs text-slate-600"><span>تاريخ الإصدار: {fmtDate(c.c.issuedAt)}</span><span dir="ltr">رمز التحقق: {c.c.code}</span></div>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-muted print:hidden">يمكن التحقق من الشهادة عبر الرابط: /verify/{c.c.code}</p>
    </div>
  );
}
