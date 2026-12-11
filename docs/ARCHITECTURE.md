# البنية المعمارية والتقنية — نادي كيان موهبة الافتراضي

## 1. تقرير فحص المشروع
عند البدء كان مجلد العمل **فارغاً بلا مشروع قائم**، فلم تُحذف أو تُستبدل أي بيانات أو وظائف. لاحظنا وجود مشروعين على Supabase في الحساب، وهما تابعان لتطبيقات أخرى، **فلم يُمسّا**. اعتُمدت بنية حديثة مناسبة لمنصة متعددة المجتمعات:

| الطبقة | التقنية | السبب |
|---|---|---|
| الإطار | Next.js 15 (App Router) + React 19 + TypeScript | واجهات وخادم في مشروع واحد، ومكونات خادم، وإجراءات خادم آمنة |
| قاعدة البيانات | PostgreSQL 16 | علائقية تدعم العلاقات المتعددة والقيود والـ JSONB |
| الوصول للبيانات | Drizzle ORM + ترحيلات SQL | أنواع آمنة، وSQL واضح، وترحيلات قابلة للمراجعة (`drizzle/`) |
| التصميم | Tailwind CSS 4 + خط IBM Plex Sans Arabic + Lucide + Recharts | RTL كامل، ووضع داكن، ورسوم بيانية |
| الاختبارات | Vitest (وحدات) + Playwright (طرف إلى طرف) | |

## 2. التصور المعماري

```
src/
├─ app/                      الواجهات (مكونات خادم) والمسارات
│  ├─ (public)/              الصفحة الرئيسية، الانضمام، الدخول، الشروط، التحقق من الشهادات
│  ├─ app/                   واجهة العضو (/app/...)
│  ├─ admin/                 لوحة الإدارة (/admin/...)
│  ├─ actions/               إجراءات الخادم (طبقة رقيقة: تحقق + صلاحية + استدعاء الخدمة)
│  ├─ api/v1/                واجهات REST (me, events, notifications, reports, privacy, health)
│  └─ files/[...path]        تقديم المرفقات للمستخدمين المسجلين فقط
├─ server/                   منطق الأعمال (مفصول عن الواجهات)
│  ├─ db/                    المخطط، الاتصال، الترحيل، البذر
│  ├─ auth.ts  rbac.ts       المصادقة والصلاحيات بالنطاقات
│  ├─ action.ts audit.ts     غلاف موحد للإجراءات + سجل التدقيق
│  └─ services/              applications, diagnostics, events, eligibility, gamification,
│                            community, member, analytics, reports, notifications, settings
├─ components/               مكونات الواجهة المشتركة
└─ lib/                      أدوات وتسميات عربية
```

**مبادئ أساسية:**
- **لا متغيرات تشغيلية في الشفرة:** الأندية والمجالات والفئات العمرية والاهتمامات وحقول التسجيل وحالات الطلبات وأنواع الفعاليات والمكونات وقواعد النقاط والمستويات والشارات وشروط الشهادات والأسئلة والأدوار كلها جداول تُدار من الواجهة. الثابت الوحيد في الشفرة **مفاتيح الصلاحيات**، لأنها تحمي وظائف برمجية، أما توزيعها على الأدوار فيُدار من الواجهة.
- **علاقات مرنة:** العضو ↔ الأندية (جدول `memberships`، متعدد)، والفعالية ↔ أي نطاق (جدول `event_targets`: all، club، specialization، group)، والمجموعة ↔ عدة مجالات أو أندية (جدول `group_scopes`).
- **فصل الاستهداف عن الأهلية:** نطاق الفعالية (لمن تظهر) منفصل عن شروط الأهلية (الجنس والعمر)، ويُطبَّق الاثنان عند التسجيل.

## 3. مخطط قاعدة البيانات (58 جدولاً)

```mermaid
erDiagram
  users ||--o| member_profiles : has
  users ||--o{ guardians : "minor has"
  users ||--o{ consents : gives
  users ||--o{ user_roles : granted
  roles ||--o{ user_roles : ""
  roles ||--o{ role_permissions : ""
  permissions ||--o{ role_permissions : ""
  users ||--o{ membership_applications : submits
  application_statuses ||--o{ membership_applications : status
  membership_applications ||--o{ application_history : log
  users ||--o{ memberships : ""
  clubs ||--o{ memberships : ""
  clubs ||--o{ club_interests : targets
  interests ||--o{ club_interests : ""
  clubs ||--o{ specializations : contains
  specializations ||--o{ specialization_members : ""
  specializations ||--o{ specialization_interests : ""
  groups ||--o{ group_scopes : "spans clubs/specs"
  groups ||--o{ group_members : ""
  diagnostic_tests ||--o{ diagnostic_questions : ""
  diagnostic_questions ||--o{ diagnostic_options : ""
  diagnostic_questions ||--o{ diagnostic_weights : "→ interests"
  users ||--o{ diagnostic_results : ""
  event_types ||--o{ events : type
  events ||--o{ event_targets : "club/spec/group/all"
  events ||--o{ event_components : contains
  component_types ||--o{ event_components : type
  events ||--o{ registrations : ""
  event_components ||--o{ registrations : "optional"
  event_components ||--o{ attendance : ""
  event_components ||--o{ evaluations : ""
  event_components ||--o{ assignment_submissions : ""
  events ||--o{ certificates : issues
  users ||--o{ posts : writes
  posts ||--o{ comments : ""
  posts ||--o{ reactions : ""
  users ||--o{ projects : owns
  users ||--o{ point_transactions : earns
  point_rules ||..o{ point_transactions : "by action key"
  badges ||--o{ user_badges : ""
  users ||--o{ achievements : ""
  users ||--o{ notifications : ""
  users ||--o{ data_requests : ""
  users ||--o{ audit_logs : actor
```

جداول أخرى: `sessions`، `settings` (قيم JSON)، `age_groups`، `form_fields`، `club_settings`، `member_interests`، `content_reports`، `project_members`، `library_items`، `levels`. المخطط الكامل في `src/server/db/schema.ts` والترحيل في `drizzle/`.

## 4. الصلاحيات (RBAC بالنطاقات)
- يُسند الدور على **نطاق**: المنصة، أو نادٍ، أو مجال، أو مجموعة، أو فعالية.
- الإسناد على نادٍ يسري على مجالاته ومجموعاته وفعالياته المستهدفة له، **ولا يتعداه** إلا بإسناد آخر (تفويض).
- الأدوار الأساسية (قابلة لتعديل صلاحياتها): مدير النظام، مدير المنصة، مدير النادي، مشرف المجال، قائد المجموعة، مدرب أو مقدم، عضو، ولي أمر. ويمكن إنشاء أدوار جديدة من «الأدوار والصلاحيات».
- كل إجراء خادم يتحقق من الصلاحية في نطاق الكيان المستهدف، ولا يكتفي بإخفاء الأزرار. التقارير والـ API مقيدة بالنطاق نفسه.

## 5. الأمان والخصوصية
- كلمات المرور بـ bcrypt، والجلسة رمز عشوائي يُخزَّن مجزأً (SHA-256) في كوكي httpOnly/SameSite، وقفل مؤقت بعد 5 محاولات فاشلة.
- ترويسات أمان (HSTS، X-Frame-Options، Referrer-Policy، Permissions-Policy، nosniff).
- المرفقات: قائمة أنواع مسموحة، وفحص التوقيع الفعلي للملف، وحد حجم من الإعدادات، وتُقدَّم للمستخدمين المسجلين فقط.
- القاصرون: بيانات وموافقة ولي الأمر إلزامية دون السن المحددة، ومراجعة مشاركاتهم قبل النشر (قابلة للتهيئة)، ولا رسائل خاصة بين الأعضاء، ولولي الأمر حساب مرتبط لمتابعة أبنائه.
- حقوق صاحب البيانات: طلب نسخة (JSON كامل)، وتصحيح، وحذف بإخفاء الهوية مع الحفاظ على سلامة الإحصاءات.
- تعليق الحسابات، وسجل تدقيق لكل عملية إدارية مع المنفذ والوقت والتفاصيل.

## 6. الشاشات
**عامة:** الرئيسية · الانضمام (متعدد الخطوات) · الدخول · الشروط والخصوصية · التحقق من الشهادة.

**العضو (/app):** الرئيسية · مجتمعاتي وأنديتي (+ صفحة النادي) · مجالاتي (+ صفحة المجال) · الفعاليات (+ صفحة الفعالية بمكوناتها والتسجيل والتقييم والتكليفات) · مجموعاتي (+ نقاش المجموعة) · مشاركاتي ومشروعاتي · مكتبتي · إنجازاتي (النقاط والشارات والشهادات ولوحة المتصدرين) · الاختبار التشخيصي · طلب العضوية · أبنائي (لولي الأمر) · الإشعارات · ملفي الشخصي.

**الإدارة (/admin):** لوحة المؤشرات · طلبات العضوية · الأعضاء · الأندية والمجتمعات · المجالات · المجموعات · الفعاليات (نظرة عامة، الإعدادات، المكونات، التسجيلات، الحضور، التقييم والشهادات) · الاختبارات التشخيصية · المحتوى والمكتبة · الإعلانات · الإشراف على المحتوى · الإنجازات والشهادات (التوثيق، الشارات، قواعد النقاط، المستويات) · المشرفون والمدربون · التقارير · إعدادات النظام (عام، الاهتمامات، الفئات العمرية، أنواع الفعاليات، أنواع المكونات، حالات الطلبات، نموذج الانضمام) · الأدوار والصلاحيات · طلبات البيانات · سجل العمليات.

## 7. واجهات API
| المسار | الوصف |
|---|---|
| `GET /api/v1/health` | حالة الخادم وقاعدة البيانات |
| `GET /api/v1/me` | المستخدم الحالي وعضوياته ونقاطه ومستواه |
| `GET /api/v1/events` | الفعاليات القادمة المتاحة للعضو وتسجيلاته |
| `GET/POST /api/v1/notifications` | الإشعارات / تعليمها مقروءة |
| `GET /api/v1/reports/:kind` | تصدير CSV (members، applications، events، specializations، diagnostics) مقيد بالنطاق |
| `GET /api/v1/privacy/export/:userId` | نسخة كاملة من البيانات الشخصية (للعضو نفسه أو لمسؤول الخصوصية) |

جميعها تعتمد جلسة الدخول نفسها. عمليات التعديل تتم عبر إجراءات الخادم (Server Actions) المحمية من CSRF بآلية Next.js.

## 8. التوسع المستقبلي
- إضافة نوع حقل أو نوع سؤال أو معيار شارة يكون بإضافة قيمة في الواجهة وفرع واحد في الخدمة المعنية.
- الإشعارات تمر بخدمة واحدة (`notify`)، ويمكن ربطها بالبريد أو الرسائل النصية دون تغيير بقية النظام.
- التطبيق خادم واحد بلا حالة (الجلسات في قاعدة البيانات)، فيمكن تشغيل عدة نسخ خلف موازن أحمال مع نقل المرفقات إلى تخزين كائنات.
