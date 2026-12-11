-- حماية الجداول على Supabase:
-- Supabase يعرض مخطط public تلقائياً عبر واجهة REST (Data API) بالمفتاح العام (anon).
-- المنصة لا تستخدم تلك الواجهة إطلاقاً، بل تتصل بقاعدة البيانات مباشرة من الخادم،
-- لذا نفعّل RLS بلا سياسات (= منع كامل) ونسحب صلاحيات أدوار الواجهة العامة،
-- فلا تُقرأ بيانات الأعضاء (ومنهم قاصرون) من خارج التطبيق.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
