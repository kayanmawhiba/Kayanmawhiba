import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/server/db";
import { getSettings } from "@/server/services/settings";
import { getCurrentUser } from "@/server/auth";
import { JoinForm } from "@/components/forms/join-form";
import { Empty } from "@/components/ui";

export const metadata = { title: "طلب الانضمام" };
export const dynamic = "force-dynamic";

export default async function JoinPage() {
  if (await getCurrentUser()) redirect("/start");
  const s = await getSettings();
  if (!s.registration_open) return <div className="mx-auto max-w-xl px-4 py-16"><Empty title="التسجيل مغلق حالياً" hint="تابعنا لمعرفة موعد فتح التسجيل القادم." icon="Lock" /></div>;
  const [fields, interests, clubs] = await Promise.all([
    db.select().from(schema.formFields).where(and(eq(schema.formFields.formKey, "application"), eq(schema.formFields.active, true))).orderBy(asc(schema.formFields.sortOrder)),
    db.select({ id: schema.interests.id, name: schema.interests.name, category: schema.interests.category }).from(schema.interests).where(eq(schema.interests.active, true)).orderBy(asc(schema.interests.sortOrder)),
    db.select({ id: schema.clubs.id, name: schema.clubs.name }).from(schema.clubs)
      .where(and(eq(schema.clubs.active, true), eq(schema.clubs.registrationOpen, true), eq(schema.clubs.visibility, "public"))).orderBy(asc(schema.clubs.sortOrder)),
  ]);
  // الحقول الأساسية الضرورية للحساب لا يمكن إخفاؤها
  const mustHave = ["full_name", "email", "birth_date", "gender"];
  const all = await db.select().from(schema.formFields).where(eq(schema.formFields.formKey, "application"));
  const visible = [...fields, ...all.filter((f) => mustHave.includes(f.key) && !f.active).map((f) => ({ ...f, required: true }))];
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-bold">طلب الانضمام إلى {s.platform_name}</h1>
      <p className="mt-2 text-muted">املأ البيانات التالية بدقة. بعد الإرسال ستنتقل إلى اختبار استكشاف الميول، ثم يراجع المختصون طلبك.</p>
      <div className="mt-6"><JoinForm fields={visible} interests={interests} clubs={clubs} guardianUnder={Number(s.guardian_required_under)} /></div>
    </div>
  );
}
