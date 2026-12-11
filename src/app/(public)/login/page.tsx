import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { ActionForm, Submit } from "@/components/client";
import { loginAction } from "@/app/actions/auth";

export const metadata = { title: "تسجيل الدخول" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/start");
  const { next } = await searchParams;
  return (
    <div className="mx-auto grid max-w-md px-4 py-16">
      <div className="card p-7 animate-fade-up">
        <h1 className="text-2xl font-bold">مرحباً بعودتك 👋</h1>
        <p className="mt-1 text-sm text-muted">سجّل الدخول لمتابعة رحلتك في نادي كيان موهبة.</p>
        <ActionForm action={loginAction} className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next ?? ""} />
          <label className="block"><span className="label">البريد الإلكتروني</span><input name="email" type="email" required autoComplete="email" className="input" dir="ltr" /></label>
          <label className="block"><span className="label">كلمة المرور</span><input name="password" type="password" required autoComplete="current-password" className="input" dir="ltr" /></label>
          <Submit className="btn-primary w-full py-3" pendingText="جارٍ الدخول...">تسجيل الدخول</Submit>
        </ActionForm>
        <p className="mt-6 text-center text-sm text-muted">ليس لديك حساب؟ <Link href="/join" className="font-semibold text-brand-600">قدّم طلب انضمام</Link></p>
      </div>
    </div>
  );
}
