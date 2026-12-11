import { getSettings } from "@/server/services/settings";
export const metadata = { title: "الشروط وسياسة الخصوصية" };
export default async function Terms() {
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12">
      <h1 className="text-2xl font-bold">الشروط وسياسة الخصوصية</h1>
      <section className="card p-6"><h2 className="mb-2 font-semibold">شروط الاستخدام</h2><p className="whitespace-pre-line text-muted leading-8">{s.terms_text}</p></section>
      <section className="card p-6"><h2 className="mb-2 font-semibold">سياسة الخصوصية وحماية البيانات</h2><p className="whitespace-pre-line text-muted leading-8">{s.privacy_text}</p>
        <p className="mt-3 text-sm text-muted">يحق لك طلب نسخة من بياناتك أو تصحيحها أو حذفها من صفحة «ملفي الشخصي» وفق نظام حماية البيانات الشخصية.</p></section>
    </div>
  );
}
