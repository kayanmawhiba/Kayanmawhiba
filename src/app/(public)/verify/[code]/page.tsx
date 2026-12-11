import { eq } from "drizzle-orm";
import { BadgeCheck, XCircle } from "lucide-react";
import { db, schema } from "@/server/db";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "التحقق من شهادة" };
export default async function Verify({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [c] = await db.select({ c: schema.certificates, name: schema.users.fullName }).from(schema.certificates)
    .innerJoin(schema.users, eq(schema.users.id, schema.certificates.userId)).where(eq(schema.certificates.code, code.toUpperCase()));
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <div className="card p-8 text-center">
        {c ? <>
          <BadgeCheck className="mx-auto size-14 text-emerald-500" />
          <h1 className="mt-3 text-xl font-bold">شهادة صحيحة وموثّقة</h1>
          <p className="mt-4 font-semibold">{c.c.title}</p>
          <p className="mt-1 text-muted">صادرة لـ: {c.name}</p>
          <p className="mt-1 text-sm text-muted">بتاريخ {fmtDate(c.c.issuedAt)} · رمز التحقق <span dir="ltr">{c.c.code}</span></p>
        </> : <>
          <XCircle className="mx-auto size-14 text-red-500" />
          <h1 className="mt-3 text-xl font-bold">لم يتم العثور على الشهادة</h1>
          <p className="mt-2 text-muted">تأكد من رمز التحقق المدخل.</p>
        </>}
      </div>
    </div>
  );
}
