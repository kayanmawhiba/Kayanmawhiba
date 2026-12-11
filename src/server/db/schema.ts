/**
 * مخطط قاعدة بيانات منصة نادي كيان موهبة الافتراضي
 *
 * مبادئ التصميم:
 * - لا يرتبط العضو بنادٍ واحد: memberships / specialization_members / group_members جداول ربط مستقلة.
 * - لا ترتبط الفعالية بجهة واحدة: event_targets جدول استهداف متعدد الأنواع.
 * - كل المتغيرات التشغيلية (الأنواع، الحالات، الحقول، الأسئلة، قواعد النقاط...) مخزنة في جداول قابلة للإدارة.
 * - الصلاحيات RBAC بنطاقات (platform / club / specialization / group / event) عبر user_roles.
 */
import {
  customType,
  pgTable, uuid, text, varchar, integer, boolean, timestamp, date, jsonb, primaryKey,
  uniqueIndex, index, real, pgEnum,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const genderEnum = pgEnum("gender", ["male", "female"]);
export const targetGenderEnum = pgEnum("target_gender", ["male", "female", "both"]);
export const userStatusEnum = pgEnum("user_status", ["active", "suspended", "pending", "deleted"]);
export const scopeTypeEnum = pgEnum("scope_type", ["platform", "club", "specialization", "group", "event"]);

// ───────────────────────────── المستخدمون والمصادقة ─────────────────────────────
export const users = pgTable("users", {
  id: id(),
  email: varchar("email", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  passwordHash: text("password_hash").notNull(),
  fullName: varchar("full_name", { length: 200 }).notNull(),
  avatarUrl: text("avatar_url"),
  status: userStatusEnum("status").notNull().default("active"),
  suspendedReason: text("suspended_reason"),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [uniqueIndex("users_email_uq").on(sql`lower(${t.email})`)]);

export const sessions = pgTable("sessions", {
  id: varchar("id", { length: 128 }).primaryKey(), // sha256 للرمز، الرمز نفسه لا يُخزن
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  userAgent: text("user_agent"),
  ip: varchar("ip", { length: 64 }),
  createdAt: createdAt(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const memberProfiles = pgTable("member_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  birthDate: date("birth_date"),
  gender: genderEnum("gender"),
  city: varchar("city", { length: 120 }),
  educationLevel: varchar("education_level", { length: 120 }),
  bio: text("bio"),
  hobbies: text("hobbies"),
  skills: text("skills"),
  experience: text("experience"),
  goals: text("goals"),
  extra: jsonb("extra").$type<Record<string, unknown>>().notNull().default({}),
  showInLeaderboard: boolean("show_in_leaderboard").notNull().default(true),
  /** نوع العضوية (التصنيف): gifted = موهوب، promising = واعد بالموهبة، null = لم يُصنَّف بعد */
  classification: varchar("classification", { length: 20 }),
  updatedAt: updatedAt(),
});

export const guardians = pgTable("guardians", {
  id: id(),
  memberUserId: uuid("member_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  guardianUserId: uuid("guardian_user_id").references(() => users.id, { onDelete: "set null" }),
  fullName: varchar("full_name", { length: 200 }).notNull(),
  relation: varchar("relation", { length: 60 }),
  phone: varchar("phone", { length: 32 }),
  email: varchar("email", { length: 255 }),
  consentGiven: boolean("consent_given").notNull().default(false),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("guardians_member_idx").on(t.memberUserId)]);

export const consents = pgTable("consents", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 40 }).notNull(), // terms | privacy | guardian | media
  version: varchar("version", { length: 40 }).notNull().default("1"),
  givenBy: varchar("given_by", { length: 40 }).notNull().default("self"),
  createdAt: createdAt(),
});

// ───────────────────────────── الأدوار والصلاحيات ─────────────────────────────
export const roles = pgTable("roles", {
  id: id(),
  key: varchar("key", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description"),
  // النطاق الطبيعي للدور: مدير النادي يُسند على نادٍ، مشرف المجال على مجال...
  defaultScope: scopeTypeEnum("default_scope").notNull().default("platform"),
  isSystem: boolean("is_system").notNull().default(false),
  createdAt: createdAt(),
});

export const permissions = pgTable("permissions", {
  key: varchar("key", { length: 80 }).primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  groupName: varchar("group_name", { length: 80 }).notNull(),
});

export const rolePermissions = pgTable("role_permissions", {
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  permissionKey: varchar("permission_key", { length: 80 }).notNull().references(() => permissions.key, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.roleId, t.permissionKey] })]);

export const userRoles = pgTable("user_roles", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  scopeType: scopeTypeEnum("scope_type").notNull().default("platform"),
  scopeId: uuid("scope_id"),
  grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [
  index("user_roles_user_idx").on(t.userId),
  uniqueIndex("user_roles_uq").on(t.userId, t.roleId, t.scopeType, sql`coalesce(${t.scopeId}, '00000000-0000-0000-0000-000000000000'::uuid)`),
]);

// ───────────────────────────── الإعدادات والقوائم الديناميكية ─────────────────────────────
export const settings = pgTable("settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

export const interests = pgTable("interests", {
  id: id(),
  name: varchar("name", { length: 120 }).notNull(),
  category: varchar("category", { length: 120 }),
  icon: varchar("icon", { length: 60 }),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const memberInterests = pgTable("member_interests", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  interestId: uuid("interest_id").notNull().references(() => interests.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 20 }).notNull().default("interest"), // interest | explore
  /** مصدر الاهتمام: self = أضافه العضو، diagnostic = اكتُشف من التشخيص، application = من طلب الانضمام */
  source: varchar("source", { length: 20 }).notNull().default("self"),
  /** مستوى الاهتمام 1–5 (اختياري) */
  level: integer("level"),
}, (t) => [primaryKey({ columns: [t.userId, t.interestId, t.kind] })]);

export const ageGroups = pgTable("age_groups", {
  id: id(),
  name: varchar("name", { length: 120 }).notNull(),
  minAge: integer("min_age"),
  maxAge: integer("max_age"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

/** حقول نماذج ديناميكية (نموذج الانضمام وغيره) */
export const formFields = pgTable("form_fields", {
  id: id(),
  formKey: varchar("form_key", { length: 60 }).notNull().default("application"),
  key: varchar("key", { length: 80 }).notNull(),
  label: varchar("label", { length: 200 }).notNull(),
  helpText: text("help_text"),
  type: varchar("type", { length: 30 }).notNull(), // text|textarea|email|tel|date|number|select|multiselect|radio|checkbox|interests
  options: jsonb("options").$type<string[]>().notNull().default([]),
  required: boolean("required").notNull().default(false),
  section: varchar("section", { length: 80 }).notNull().default("عام"),
  // الحقول الأساسية مرتبطة بأعمدة الملف الشخصي ويمكن إخفاؤها أو تعديل تسمياتها دون حذفها
  isCore: boolean("is_core").notNull().default(false),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
}, (t) => [uniqueIndex("form_fields_key_uq").on(t.formKey, t.key)]);

// ───────────────────────────── المجتمعات والأندية ─────────────────────────────
export const clubs = pgTable("clubs", {
  id: id(),
  kind: varchar("kind", { length: 20 }).notNull().default("club"), // community | club
  /** دور المجتمع في هيكل النادي: gifted = مجتمع الموهوبين، promising = مجتمع الواعدين، null = مجتمع إضافي */
  tier: varchar("tier", { length: 20 }),
  /** هل يحتوي المجتمع على مجموعات اهتمام يمكن الانضمام إليها */
  interestGroupsEnabled: boolean("interest_groups_enabled").notNull().default(false),
  vision: text("vision"),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  name: varchar("name", { length: 200 }).notNull(),
  logoUrl: text("logo_url"),
  color: varchar("color", { length: 20 }).notNull().default("#0E7490"),
  description: text("description"),
  goals: text("goals"),
  foundedAt: date("founded_at"),
  active: boolean("active").notNull().default(true),
  targetGender: targetGenderEnum("target_gender").notNull().default("both"),
  minAge: integer("min_age"),
  maxAge: integer("max_age"),
  membershipConditions: text("membership_conditions"),
  admissionMethod: varchar("admission_method", { length: 30 }).notNull().default("approval"), // open | approval | diagnostic | invite
  capacity: integer("capacity"),
  managerUserId: uuid("manager_user_id").references(() => users.id, { onDelete: "set null" }),
  visibility: varchar("visibility", { length: 20 }).notNull().default("public"), // public | members | hidden
  registrationOpen: boolean("registration_open").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** إعدادات النادي الإضافية (سياسات قابلة للتهيئة) */
export const clubSettings = pgTable("club_settings", {
  clubId: uuid("club_id").primaryKey().references(() => clubs.id, { onDelete: "cascade" }),
  maxSpecializationsPerMember: integer("max_specializations_per_member"), // null = بلا حد
  specializationJoinPolicy: varchar("specialization_join_policy", { length: 20 }).notNull().default("approval"), // open | approval | assigned
  allowMemberPosts: boolean("allow_member_posts").notNull().default(true),
  moderatePosts: boolean("moderate_posts").notNull().default(false),
  allowMultiClubMembership: boolean("allow_multi_club_membership").notNull().default(true),
  extra: jsonb("extra").$type<Record<string, unknown>>().notNull().default({}),
});

export const clubInterests = pgTable("club_interests", {
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  interestId: uuid("interest_id").notNull().references(() => interests.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.clubId, t.interestId] })]);

export const memberships = pgTable("memberships", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 20 }).notNull().default("active"), // active | pending | waitlist | suspended | ended
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  applicationId: uuid("application_id"),
  notes: text("notes"),
  /** تاريخ انتهاء العضوية إن كانت السياسة تتطلب التجديد */
  expiresAt: timestamp("expires_at", { withTimezone: true }),
}, (t) => [uniqueIndex("memberships_uq").on(t.userId, t.clubId), index("memberships_club_idx").on(t.clubId)]);

/** سجل تاريخي لتغييرات العضوية والتصنيف (قرارات إدارية موثقة) */
export const membershipChanges = pgTable("membership_changes", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  action: varchar("action", { length: 30 }).notNull(), // transfer | classify | suspend | reactivate | end | renew | join
  fromClubId: uuid("from_club_id").references(() => clubs.id, { onDelete: "set null" }),
  toClubId: uuid("to_club_id").references(() => clubs.id, { onDelete: "set null" }),
  fromClassification: varchar("from_classification", { length: 20 }),
  toClassification: varchar("to_classification", { length: 20 }),
  reason: text("reason"),
  decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("membership_changes_user_idx").on(t.userId)]);

// ───────────────────────────── طلبات العضوية ─────────────────────────────
export const applicationStatuses = pgTable("application_statuses", {
  key: varchar("key", { length: 40 }).primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  color: varchar("color", { length: 20 }).notNull().default("#64748B"),
  // عند الانتقال لهذه الحالة: accept = إنشاء عضوية في الجهة المحددة | reject | pending
  outcome: varchar("outcome", { length: 20 }).notNull().default("pending"),
  defaultClubId: uuid("default_club_id").references(() => clubs.id, { onDelete: "set null" }),
  isInitial: boolean("is_initial").notNull().default(false),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const membershipApplications = pgTable("membership_applications", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  statusKey: varchar("status_key", { length: 40 }).notNull().references(() => applicationStatuses.key),
  answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
  requestedClubId: uuid("requested_club_id").references(() => clubs.id, { onDelete: "set null" }),
  targetClubId: uuid("target_club_id").references(() => clubs.id, { onDelete: "set null" }),
  decisionReason: text("decision_reason"),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("applications_status_idx").on(t.statusKey)]);

export const applicationHistory = pgTable("application_history", {
  id: id(),
  applicationId: uuid("application_id").notNull().references(() => membershipApplications.id, { onDelete: "cascade" }),
  fromStatus: varchar("from_status", { length: 40 }),
  toStatus: varchar("to_status", { length: 40 }).notNull(),
  targetClubId: uuid("target_club_id"),
  note: text("note"),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

// ───────────────────────────── الاختبار التشخيصي ─────────────────────────────
export const diagnosticTests = pgTable("diagnostic_tests", {
  id: id(),
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description"),
  instructions: text("instructions"),
  active: boolean("active").notNull().default(true),
  isDefault: boolean("is_default").notNull().default(false),
  showResultToMember: boolean("show_result_to_member").notNull().default(true),
  createdAt: createdAt(),
});

export const diagnosticQuestions = pgTable("diagnostic_questions", {
  id: id(),
  testId: uuid("test_id").notNull().references(() => diagnosticTests.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 20 }).notNull(), // mcq | multi | scale | scenario
  text: text("text").notNull(),
  helpText: text("help_text"),
  scaleMax: integer("scale_max").notNull().default(5),
  required: boolean("required").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const diagnosticOptions = pgTable("diagnostic_options", {
  id: id(),
  questionId: uuid("question_id").notNull().references(() => diagnosticQuestions.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

/**
 * أوزان التحليل: كل خيار (أو سؤال تقييم ذاتي) يضيف وزناً لبُعد اهتمام.
 * الأبعاد هي جدول interests نفسه، والمجالات/الأندية مرتبطة بالاهتمامات، فتُشتق التوصيات دون أي ثوابت برمجية.
 */
export const diagnosticWeights = pgTable("diagnostic_weights", {
  id: id(),
  questionId: uuid("question_id").notNull().references(() => diagnosticQuestions.id, { onDelete: "cascade" }),
  optionId: uuid("option_id").references(() => diagnosticOptions.id, { onDelete: "cascade" }),
  interestId: uuid("interest_id").notNull().references(() => interests.id, { onDelete: "cascade" }),
  weight: real("weight").notNull().default(1),
});

export const diagnosticResults = pgTable("diagnostic_results", {
  id: id(),
  testId: uuid("test_id").notNull().references(() => diagnosticTests.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  applicationId: uuid("application_id").references(() => membershipApplications.id, { onDelete: "set null" }),
  answers: jsonb("answers").$type<Record<string, unknown>>().notNull().default({}),
  scores: jsonb("scores").$type<Record<string, number>>().notNull().default({}),
  recommendations: jsonb("recommendations").$type<{ type: string; id: string; name: string; score: number }[]>().notNull().default([]),
  reviewerNotes: text("reviewer_notes"),
  completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("diag_results_user_idx").on(t.userId)]);

// ───────────────────────────── المجالات التخصصية والمجموعات ─────────────────────────────
export const specializations = pgTable("specializations", {
  id: id(),
  clubId: uuid("club_id").notNull().references(() => clubs.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 200 }).notNull(),
  description: text("description"),
  goals: text("goals"),
  imageUrl: text("image_url"),
  color: varchar("color", { length: 20 }).notNull().default("#2563EB"),
  icon: varchar("icon", { length: 60 }),
  supervisorUserId: uuid("supervisor_user_id").references(() => users.id, { onDelete: "set null" }),
  joinConditions: text("join_conditions"),
  joinPolicy: varchar("join_policy", { length: 20 }), // null = يتبع إعداد النادي
  capacity: integer("capacity"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const specializationInterests = pgTable("specialization_interests", {
  specializationId: uuid("specialization_id").notNull().references(() => specializations.id, { onDelete: "cascade" }),
  interestId: uuid("interest_id").notNull().references(() => interests.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.specializationId, t.interestId] })]);

export const specializationMembers = pgTable("specialization_members", {
  id: id(),
  specializationId: uuid("specialization_id").notNull().references(() => specializations.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 20 }).notNull().default("active"), // active | pending | ended
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  /** المجموعة الرئيسية للعضو (واحدة على الأكثر لكل عضو) */
  isPrimary: boolean("is_primary").notNull().default(false),
}, (t) => [uniqueIndex("spec_members_uq").on(t.specializationId, t.userId),
  uniqueIndex("spec_members_primary_uq").on(t.userId).where(sql`${t.isPrimary}`)]);

/** فريق إشراف مجموعة الاهتمام (إضافة إلى المشرف الرئيسي) */
export const specializationStaff = pgTable("specialization_staff", {
  specializationId: uuid("specialization_id").notNull().references(() => specializations.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 30 }).notNull().default("assistant"), // assistant | mentor | coordinator
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.specializationId, t.userId] })]);

/** خطة مجموعة الاهتمام */
export const groupPlans = pgTable("group_plans", {
  id: id(),
  specializationId: uuid("specialization_id").notNull().references(() => specializations.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 250 }).notNull(),
  goal: text("goal"),
  startDate: date("start_date"),
  endDate: date("end_date"),
  status: varchar("status", { length: 20 }).notNull().default("active"), // draft | active | completed
  visibleToMembers: boolean("visible_to_members").notNull().default(true),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("group_plans_spec_idx").on(t.specializationId)]);

/** بنود الخطة: مبادرات، وأنشطة ومشروعات ومخرجات تحتها */
export const planItems = pgTable("plan_items", {
  id: id(),
  planId: uuid("plan_id").notNull().references(() => groupPlans.id, { onDelete: "cascade" }),
  parentId: uuid("parent_id"),
  kind: varchar("kind", { length: 20 }).notNull().default("activity"), // initiative | activity | project | output | milestone
  title: varchar("title", { length: 250 }).notNull(),
  description: text("description"),
  ownerUserId: uuid("owner_user_id").references(() => users.id, { onDelete: "set null" }),
  startDate: date("start_date"),
  endDate: date("end_date"),
  kpi: text("kpi"),
  status: varchar("status", { length: 20 }).notNull().default("planned"), // planned | in_progress | done | blocked
  progress: integer("progress").notNull().default(0),
  eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("plan_items_plan_idx").on(t.planId)]);

export const groups = pgTable("groups", {
  id: id(),
  name: varchar("name", { length: 200 }).notNull(),
  description: text("description"),
  goals: text("goals"),
  leaderUserId: uuid("leader_user_id").references(() => users.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
  discussionEnabled: boolean("discussion_enabled").notNull().default(true),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/** المجموعة قد تتبع مجالاً واحداً أو تكون مشتركة بين عدة مجالات/أندية */
export const groupScopes = pgTable("group_scopes", {
  groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  scopeType: varchar("scope_type", { length: 20 }).notNull(), // club | specialization
  scopeId: uuid("scope_id").notNull(),
}, (t) => [primaryKey({ columns: [t.groupId, t.scopeType, t.scopeId] })]);

export const groupMembers = pgTable("group_members", {
  groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 20 }).notNull().default("member"), // leader | member
  status: varchar("status", { length: 20 }).notNull().default("active"), // active | invited | declined
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.groupId, t.userId] })]);

// ───────────────────────────── الفعاليات ─────────────────────────────
export const eventTypes = pgTable("event_types", {
  id: id(),
  name: varchar("name", { length: 120 }).notNull(),
  icon: varchar("icon", { length: 60 }).notNull().default("calendar"),
  color: varchar("color", { length: 20 }).notNull().default("#0E7490"),
  defaultStructure: varchar("default_structure", { length: 20 }).notNull().default("single"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const componentTypes = pgTable("component_types", {
  id: id(),
  name: varchar("name", { length: 120 }).notNull(),
  icon: varchar("icon", { length: 60 }).notNull().default("circle"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const events = pgTable("events", {
  id: id(),
  title: varchar("title", { length: 250 }).notNull(),
  summary: text("summary"),
  description: text("description"),
  typeId: uuid("type_id").references(() => eventTypes.id, { onDelete: "set null" }),
  structure: varchar("structure", { length: 20 }).notNull().default("single"), // single | extended | composite
  status: varchar("status", { length: 20 }).notNull().default("draft"), // draft | published | closed | cancelled | archived
  coverUrl: text("cover_url"),
  startAt: timestamp("start_at", { withTimezone: true }),
  endAt: timestamp("end_at", { withTimezone: true }),
  location: text("location"),
  onlineUrl: text("online_url"),
  capacity: integer("capacity"),
  // التسجيل
  registrationMode: varchar("registration_mode", { length: 20 }).notNull().default("auto"), // auto | approval | invite | none
  registrationLevel: varchar("registration_level", { length: 20 }).notNull().default("event"), // event | component | both
  registrationOpensAt: timestamp("registration_opens_at", { withTimezone: true }),
  registrationClosesAt: timestamp("registration_closes_at", { withTimezone: true }),
  waitlistEnabled: boolean("waitlist_enabled").notNull().default(true),
  // الأهلية — منفصلة عن نطاق الاستهداف
  eligibleGender: targetGenderEnum("eligible_gender").notNull().default("both"),
  eligibleMinAge: integer("eligible_min_age"),
  eligibleMaxAge: integer("eligible_max_age"),
  eligibilityNotes: text("eligibility_notes"),
  // الشهادات والتحفيز
  certificateEnabled: boolean("certificate_enabled").notNull().default(false),
  certificateMinAttendance: integer("certificate_min_attendance").notNull().default(75),
  certificateTitle: varchar("certificate_title", { length: 250 }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index("events_start_idx").on(t.startAt)]);

/** نطاق الفعالية: all | club | specialization | group — متعدد */
export const eventTargets = pgTable("event_targets", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  targetType: varchar("target_type", { length: 20 }).notNull(),
  targetId: uuid("target_id"),
}, (t) => [index("event_targets_event_idx").on(t.eventId), index("event_targets_target_idx").on(t.targetType, t.targetId)]);

export const eventComponents = pgTable("event_components", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  typeId: uuid("type_id").references(() => componentTypes.id, { onDelete: "set null" }),
  title: varchar("title", { length: 250 }).notNull(),
  description: text("description"),
  presenterName: varchar("presenter_name", { length: 200 }),
  presenterUserId: uuid("presenter_user_id").references(() => users.id, { onDelete: "set null" }),
  startAt: timestamp("start_at", { withTimezone: true }),
  endAt: timestamp("end_at", { withTimezone: true }),
  location: text("location"),
  onlineUrl: text("online_url"),
  capacity: integer("capacity"),
  conditions: text("conditions"),
  attendanceRequired: boolean("attendance_required").notNull().default(true),
  materials: jsonb("materials").$type<{ title: string; url: string }[]>().notNull().default([]),
  assignment: text("assignment"),
  evaluationEnabled: boolean("evaluation_enabled").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [index("components_event_idx").on(t.eventId)]);

export const registrations = pgTable("registrations", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  componentId: uuid("component_id").references(() => eventComponents.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 20 }).notNull().default("confirmed"), // pending | confirmed | waitlisted | rejected | cancelled
  note: text("note"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex("registrations_uq").on(t.eventId, t.userId, sql`coalesce(${t.componentId}, '00000000-0000-0000-0000-000000000000'::uuid)`),
  index("registrations_user_idx").on(t.userId),
]);

export const attendance = pgTable("attendance", {
  id: id(),
  componentId: uuid("component_id").notNull().references(() => eventComponents.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 20 }).notNull().default("present"), // present | late | absent | excused
  markedBy: uuid("marked_by").references(() => users.id, { onDelete: "set null" }),
  markedAt: timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("attendance_uq").on(t.componentId, t.userId)]);

export const evaluations = pgTable("evaluations", {
  id: id(),
  eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
  componentId: uuid("component_id").references(() => eventComponents.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("evaluations_uq").on(t.eventId, t.userId, sql`coalesce(${t.componentId}, '00000000-0000-0000-0000-000000000000'::uuid)`)]);

export const assignmentSubmissions = pgTable("assignment_submissions", {
  id: id(),
  componentId: uuid("component_id").notNull().references(() => eventComponents.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  content: text("content"),
  url: text("url"),
  grade: integer("grade"),
  feedback: text("feedback"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("submissions_uq").on(t.componentId, t.userId)]);

// ───────────────────────────── المجتمع والتفاعل ─────────────────────────────
export const posts = pgTable("posts", {
  id: id(),
  authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  scopeType: varchar("scope_type", { length: 20 }).notNull(), // platform | club | specialization | group
  scopeId: uuid("scope_id"),
  kind: varchar("kind", { length: 20 }).notNull().default("post"), // post | question | announcement | project
  title: varchar("title", { length: 250 }),
  content: text("content").notNull(),
  attachments: jsonb("attachments").$type<{ name: string; url: string; type: string }[]>().notNull().default([]),
  status: varchar("status", { length: 20 }).notNull().default("published"), // published | pending | hidden
  pinned: boolean("pinned").notNull().default(false),
  projectId: uuid("project_id"),
  createdAt: createdAt(),
}, (t) => [index("posts_scope_idx").on(t.scopeType, t.scopeId)]);

export const comments = pgTable("comments", {
  id: id(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  content: text("content").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("published"),
  createdAt: createdAt(),
});

export const reactions = pgTable("reactions", {
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 20 }).notNull().default("like"),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.postId, t.userId] })]);

export const contentReports = pgTable("content_reports", {
  id: id(),
  reporterId: uuid("reporter_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  entityType: varchar("entity_type", { length: 20 }).notNull(), // post | comment
  entityId: uuid("entity_id").notNull(),
  reason: text("reason"),
  status: varchar("status", { length: 20 }).notNull().default("open"), // open | resolved | dismissed
  createdAt: createdAt(),
});

export const projects = pgTable("projects", {
  id: id(),
  title: varchar("title", { length: 250 }).notNull(),
  description: text("description"),
  ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  groupId: uuid("group_id").references(() => groups.id, { onDelete: "set null" }),
  specializationId: uuid("specialization_id").references(() => specializations.id, { onDelete: "set null" }),
  eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
  status: varchar("status", { length: 20 }).notNull().default("in_progress"), // idea | in_progress | submitted | approved
  links: jsonb("links").$type<{ title: string; url: string }[]>().notNull().default([]),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const projectMembers = pgTable("project_members", {
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.projectId, t.userId] })]);

export const libraryItems = pgTable("library_items", {
  id: id(),
  title: varchar("title", { length: 250 }).notNull(),
  description: text("description"),
  type: varchar("type", { length: 20 }).notNull().default("link"), // link | file | video | article
  url: text("url").notNull(),
  scopeType: varchar("scope_type", { length: 20 }).notNull().default("platform"),
  scopeId: uuid("scope_id"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

// ───────────────────────────── التحفيز والإنجازات ─────────────────────────────
export const pointRules = pgTable("point_rules", {
  id: id(),
  action: varchar("action", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 160 }).notNull(),
  points: integer("points").notNull().default(0),
  dailyCap: integer("daily_cap"),
  active: boolean("active").notNull().default(true),
});

export const pointTransactions = pgTable("point_transactions", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  points: integer("points").notNull(),
  action: varchar("action", { length: 60 }).notNull(),
  reason: text("reason"),
  refType: varchar("ref_type", { length: 40 }),
  refId: uuid("ref_id"),
  createdAt: createdAt(),
}, (t) => [index("points_user_idx").on(t.userId)]);

export const levels = pgTable("levels", {
  id: id(),
  name: varchar("name", { length: 120 }).notNull(),
  minPoints: integer("min_points").notNull(),
  color: varchar("color", { length: 20 }).notNull().default("#0E7490"),
});

export const badges = pgTable("badges", {
  id: id(),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description"),
  icon: varchar("icon", { length: 60 }).notNull().default("award"),
  color: varchar("color", { length: 20 }).notNull().default("#F59E0B"),
  // قاعدة المنح: { metric: points|events_attended|posts|projects|certificates|manual, min: number }
  rule: jsonb("rule").$type<{ metric: string; min?: number }>().notNull().default({ metric: "manual" }),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const userBadges = pgTable("user_badges", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  badgeId: uuid("badge_id").notNull().references(() => badges.id, { onDelete: "cascade" }),
  awardedBy: uuid("awarded_by").references(() => users.id, { onDelete: "set null" }),
  awardedAt: timestamp("awarded_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.badgeId] })]);

export const achievements = pgTable("achievements", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 250 }).notNull(),
  description: text("description"),
  kind: varchar("kind", { length: 30 }).notNull().default("other"), // award | competition | project | certificate | other
  achievedAt: date("achieved_at"),
  evidenceUrl: text("evidence_url"),
  clubId: uuid("club_id").references(() => clubs.id, { onDelete: "set null" }),
  specializationId: uuid("specialization_id").references(() => specializations.id, { onDelete: "set null" }),
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending | verified | rejected
  verifiedBy: uuid("verified_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

export const certificates = pgTable("certificates", {
  id: id(),
  code: varchar("code", { length: 24 }).notNull().unique(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
  title: varchar("title", { length: 250 }).notNull(),
  attendanceRate: integer("attendance_rate"),
  issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
  issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("certificates_event_user_uq").on(t.eventId, t.userId)]);

// ───────────────────────────── الإشعارات والحوكمة ─────────────────────────────
export const notifications = pgTable("notifications", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 40 }).notNull().default("info"),
  title: varchar("title", { length: 250 }).notNull(),
  body: text("body"),
  link: text("link"),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [index("notifications_user_idx").on(t.userId, t.readAt)]);

export const auditLogs = pgTable("audit_logs", {
  id: id(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: varchar("action", { length: 80 }).notNull(),
  entityType: varchar("entity_type", { length: 60 }).notNull(),
  entityId: varchar("entity_id", { length: 80 }),
  data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
  ip: varchar("ip", { length: 64 }),
  createdAt: createdAt(),
}, (t) => [index("audit_created_idx").on(t.createdAt)]);

export const dataRequests = pgTable("data_requests", {
  id: id(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 20 }).notNull(), // delete | export | correct
  details: text("details"),
  status: varchar("status", { length: 20 }).notNull().default("open"), // open | in_progress | completed | rejected
  resolutionNote: text("resolution_note"),
  handledBy: uuid("handled_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

// ───────────────────────────── المرفقات ─────────────
// تُخزَّن المرفقات داخل قاعدة البيانات لتعمل المنصة على الاستضافات بلا قرص دائم (Serverless)،
// وتُقدَّم فقط للمستخدمين المسجلين عبر /files/<id>.<ext>
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
export const storedFiles = pgTable("stored_files", {
  id: id(),
  ext: varchar("ext", { length: 10 }).notNull(),
  mime: varchar("mime", { length: 120 }).notNull(),
  name: varchar("name", { length: 200 }),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});
