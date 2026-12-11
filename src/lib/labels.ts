export const GENDER: Record<string, string> = { male: "ذكر", female: "أنثى" };
export const TARGET_GENDER: Record<string, string> = { male: "ذكور", female: "إناث", both: "ذكور وإناث" };
export const CLUB_KIND: Record<string, string> = { community: "مجتمع", club: "نادٍ" };
export const ADMISSION: Record<string, string> = { open: "انضمام مباشر", approval: "بموافقة الإدارة", diagnostic: "بعد الاختبار التشخيصي", invite: "بالدعوة فقط" };
export const VISIBILITY: Record<string, string> = { public: "ظاهر للجميع", members: "للأعضاء فقط", hidden: "مخفي" };
export const MEMBERSHIP_STATUS: Record<string, string> = { active: "نشطة", pending: "بانتظار الموافقة", waitlist: "قائمة الانتظار", suspended: "معلّقة", ended: "منتهية" };
export const EVENT_STATUS: Record<string, string> = { draft: "مسودة", published: "منشورة", closed: "مغلقة", cancelled: "ملغاة", archived: "مؤرشفة" };
export const EVENT_STRUCTURE: Record<string, string> = { single: "بمكون واحد", extended: "ممتدة (عدة لقاءات)", composite: "مركبة (ملتقى متعدد المكونات)" };
export const REG_MODE: Record<string, string> = { auto: "تسجيل تلقائي", approval: "بطلب موافقة", invite: "بالدعوة", none: "بدون تسجيل" };
export const REG_LEVEL: Record<string, string> = { event: "الفعالية كاملة", component: "مكونات محددة", both: "الفعالية أو مكوناتها" };
export const REG_STATUS: Record<string, string> = { pending: "بانتظار الموافقة", confirmed: "مؤكد", waitlisted: "قائمة الانتظار", rejected: "مرفوض", cancelled: "ملغى" };
export const ATTEND_STATUS: Record<string, string> = { present: "حاضر", late: "متأخر", absent: "غائب", excused: "معتذر" };
export const TARGET_TYPE: Record<string, string> = { all: "جميع الأعضاء المؤهلين", club: "نادٍ / مجتمع", specialization: "مجال تخصصي", group: "مجموعة" };
export const QUESTION_TYPE: Record<string, string> = { mcq: "اختيار من متعدد", multi: "اختيارات متعددة", scale: "تقييم ذاتي (مقياس)", scenario: "موقف واختيار" };
export const POST_KIND: Record<string, string> = { post: "مشاركة", question: "سؤال", announcement: "إعلان", project: "عرض مشروع" };
export const PROJECT_STATUS: Record<string, string> = { idea: "فكرة", in_progress: "قيد التنفيذ", submitted: "مُسلَّم", approved: "معتمد" };
export const ACH_KIND: Record<string, string> = { award: "جائزة", competition: "مسابقة", project: "مشروع", certificate: "شهادة", other: "أخرى" };
export const ACH_STATUS: Record<string, string> = { pending: "بانتظار التحقق", verified: "موثّق", rejected: "مرفوض" };
export const USER_STATUS: Record<string, string> = { active: "نشط", suspended: "معلّق", pending: "معلّق التفعيل", deleted: "محذوف" };
export const DATA_REQ_TYPE: Record<string, string> = { delete: "حذف البيانات", export: "نسخة من البيانات", correct: "تصحيح البيانات" };
export const DATA_REQ_STATUS: Record<string, string> = { open: "جديد", in_progress: "قيد المعالجة", completed: "مكتمل", rejected: "مرفوض" };
export const SCOPE: Record<string, string> = { platform: "المنصة كاملة", club: "نادٍ", specialization: "مجال", group: "مجموعة", event: "فعالية" };
export const BADGE_METRIC: Record<string, string> = {
  manual: "منح يدوي", points: "مجموع النقاط", events_attended: "عدد الفعاليات المحضورة", posts: "عدد المشاركات",
  projects: "عدد المشروعات", certificates: "عدد الشهادات", achievements: "عدد الإنجازات الموثقة",
};
export const FIELD_TYPE: Record<string, string> = {
  text: "نص قصير", textarea: "نص طويل", email: "بريد إلكتروني", tel: "رقم جوال", date: "تاريخ", number: "رقم",
  select: "قائمة منسدلة", radio: "اختيار واحد", multiselect: "اختيارات متعددة", checkbox: "موافقة / مربع اختيار", interests: "اختيار من الاهتمامات",
};
