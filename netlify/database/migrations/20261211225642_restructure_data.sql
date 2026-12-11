-- إعادة الهيكلة: نادٍ واحد، مجتمعان رئيسيان، مجموعات اهتمام. بيانات فقط (لا تغيير في البنية).
-- لا يُحذف أي سجل: الأندية المدموجة تُخفى وتنتهي عضوياتها مع توثيق القرار.

-- 1) تحديد المجتمعين الرئيسيين
UPDATE clubs SET tier = 'gifted', kind = 'community', interest_groups_enabled = true,
  name = CASE WHEN name = 'نادي كيان موهبة' THEN 'مجتمع كيان موهبة' ELSE name END,
  description = CASE WHEN name = 'نادي كيان موهبة' THEN 'مجتمع الأعضاء المصنفين موهوبين وفق معايير القبول المعتمدة في الجمعية، يضم مجموعات اهتمام تخصصية وبرامج ومشروعات وتحديات.' ELSE description END,
  vision = COALESCE(vision, 'بيئة رقمية تجمع الموهوبين في مجموعات اهتمام تخصصية ليبتكروا ويتعاونوا ويحققوا أثراً.')
WHERE slug = 'kayan-club';
UPDATE clubs SET tier = 'promising', interest_groups_enabled = false,
  vision = COALESCE(vision, 'مساحة لتنمية القدرات واكتشاف الميول والاستعداد للالتحاق ببرامج الموهبة.')
WHERE slug = 'promising';

-- 2) دمج الأندية الإضافية في مجتمع كيان موهبة (تصبح مجالاتها مجموعات اهتمام فيه)
CREATE TEMP TABLE _merge AS
  SELECT c.id AS old_id, g.id AS new_id FROM clubs c CROSS JOIN (SELECT id FROM clubs WHERE slug = 'kayan-club') g
  WHERE c.slug IN ('innovators-girls', 'pioneers-boys', 'young-talents', 'university-researchers');

-- اسم مكرر بعد الدمج
UPDATE specializations SET name = 'ريادة الأعمال للناشئة'
WHERE name = 'القيادة وريادة الأعمال' AND club_id IN (SELECT old_id FROM _merge);

-- مشرفو الأندية المدموجة يصبحون مشرفين على مجموعات الاهتمام التي جاءت من أنديتهم
INSERT INTO user_roles (user_id, role_id, scope_type, scope_id)
SELECT ur.user_id, (SELECT id FROM roles WHERE key = 'specialization_supervisor'), 'specialization', s.id
FROM user_roles ur JOIN roles r ON r.id = ur.role_id AND r.key = 'club_manager'
JOIN _merge m ON ur.scope_type = 'club' AND ur.scope_id = m.old_id
JOIN specializations s ON s.club_id = m.old_id
ON CONFLICT DO NOTHING;
DELETE FROM user_roles WHERE scope_type = 'club' AND scope_id IN (SELECT old_id FROM _merge);

UPDATE specializations s SET club_id = m.new_id FROM _merge m WHERE s.club_id = m.old_id;

-- عضويات أعضاء الأندية المدموجة تنتقل إلى مجتمع كيان موهبة
INSERT INTO membership_changes (user_id, action, from_club_id, to_club_id, reason)
SELECT ms.user_id, 'transfer', ms.club_id, m.new_id, 'إعادة هيكلة النادي: دمج الأندية في مجتمع كيان موهبة'
FROM memberships ms JOIN _merge m ON m.old_id = ms.club_id WHERE ms.status = 'active';
INSERT INTO memberships (user_id, club_id, status, joined_at, notes)
SELECT DISTINCT ON (ms.user_id) ms.user_id, m.new_id, 'active', ms.joined_at, 'انتقلت ضمن إعادة الهيكلة'
FROM memberships ms JOIN _merge m ON m.old_id = ms.club_id WHERE ms.status = 'active'
ORDER BY ms.user_id, ms.joined_at
ON CONFLICT (user_id, club_id) DO UPDATE SET status = 'active';
UPDATE memberships SET status = 'ended', notes = 'أُنهيت بالدمج في مجتمع كيان موهبة' WHERE club_id IN (SELECT old_id FROM _merge);

-- إعادة توجيه المراجع
UPDATE event_targets t SET target_id = m.new_id FROM _merge m WHERE t.target_type = 'club' AND t.target_id = m.old_id;
DELETE FROM event_targets a USING event_targets b
WHERE a.ctid > b.ctid AND a.event_id = b.event_id AND a.target_type = b.target_type AND a.target_id IS NOT DISTINCT FROM b.target_id;
INSERT INTO group_scopes (group_id, scope_type, scope_id)
SELECT gs.group_id, 'club', m.new_id FROM group_scopes gs JOIN _merge m ON gs.scope_type = 'club' AND gs.scope_id = m.old_id ON CONFLICT DO NOTHING;
DELETE FROM group_scopes WHERE scope_type = 'club' AND scope_id IN (SELECT old_id FROM _merge);
UPDATE posts p SET scope_id = m.new_id FROM _merge m WHERE p.scope_type = 'club' AND p.scope_id = m.old_id;
UPDATE library_items l SET scope_id = m.new_id FROM _merge m WHERE l.scope_type = 'club' AND l.scope_id = m.old_id;
INSERT INTO club_interests (club_id, interest_id) SELECT m.new_id, ci.interest_id FROM club_interests ci JOIN _merge m ON m.old_id = ci.club_id ON CONFLICT DO NOTHING;
UPDATE membership_applications a SET requested_club_id = m.new_id FROM _merge m WHERE a.requested_club_id = m.old_id;
UPDATE membership_applications a SET target_club_id = m.new_id FROM _merge m WHERE a.target_club_id = m.old_id;
UPDATE application_statuses a SET default_club_id = m.new_id FROM _merge m WHERE a.default_club_id = m.old_id;
UPDATE clubs SET active = false, visibility = 'hidden', registration_open = false, manager_user_id = NULL WHERE id IN (SELECT old_id FROM _merge);
DROP TABLE _merge;

-- 3) تصنيف الأعضاء الحاليين حسب مجتمعهم (موثّق في السجل)
UPDATE member_profiles p SET classification = 'gifted'
WHERE p.classification IS NULL AND EXISTS (SELECT 1 FROM memberships m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = p.user_id AND m.status = 'active' AND c.tier = 'gifted');
UPDATE member_profiles p SET classification = 'promising'
WHERE p.classification IS NULL AND EXISTS (SELECT 1 FROM memberships m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = p.user_id AND m.status = 'active' AND c.tier = 'promising');
INSERT INTO membership_changes (user_id, action, to_classification, reason)
SELECT user_id, 'classify', classification, 'تصنيف أولي عند إعادة الهيكلة حسب المجتمع الحالي' FROM member_profiles WHERE classification IS NOT NULL;

-- 4) المجموعة الرئيسية: أقدم مجموعة اهتمام نشطة لكل عضو
UPDATE specialization_members sm SET is_primary = true FROM (
  SELECT DISTINCT ON (user_id) id FROM specialization_members WHERE status = 'active' ORDER BY user_id, joined_at
) f WHERE sm.id = f.id AND NOT EXISTS (SELECT 1 FROM specialization_members x WHERE x.user_id = sm.user_id AND x.is_primary);

-- 5) الأدوار: مسميات الهيكل الجديد وأدوار جديدة وصلاحيات جديدة
UPDATE roles SET name = 'مدير النادي', description = 'إدارة النادي بمجتمعيه ومجموعاته وفعالياته عدا الأدوار' WHERE key = 'platform_admin';
UPDATE roles SET name = 'مشرف مجتمع', description = 'الإشراف على مجتمع محدد ومجموعات اهتمامه وفعالياته' WHERE key = 'club_manager';
UPDATE roles SET name = 'مشرف مجموعة اهتمام', description = 'إدارة مجموعة اهتمام وخطتها وفعالياتها ومشروعاتها' WHERE key = 'specialization_supervisor';
UPDATE roles SET name = 'قائد فريق', description = 'قيادة فريق داخل مجموعة اهتمام ونشر إعلاناته' WHERE key = 'group_leader';
INSERT INTO roles (key, name, description, default_scope, is_system) VALUES
  ('membership_officer', 'مسؤول العضويات', 'مراجعة الطلبات وتصنيف الأعضاء ونقلهم بين المجتمعين', 'platform', true),
  ('event_coordinator', 'منسق فعالية', 'تنسيق فعالية محددة: التسجيلات والحضور والمواد', 'event', true)
ON CONFLICT (key) DO NOTHING;
INSERT INTO permissions (key, name, group_name) VALUES
  ('members.classify', 'تصنيف العضو ونقله بين المجتمعات', 'العضويات'),
  ('plans.manage', 'إدارة خطط مجموعات الاهتمام وتقويمها', 'المجتمعات والمجموعات'),
  ('projects.manage', 'إدارة المشروعات ومتابعتها', 'المجتمعات والمجموعات')
ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, group_name = EXCLUDED.group_name;
UPDATE permissions SET group_name = 'المجتمعات والمجموعات' WHERE key IN ('clubs.manage', 'clubs.members', 'specializations.manage', 'groups.manage');
UPDATE permissions SET name = 'إنشاء وتعديل المجتمعات' WHERE key = 'clubs.manage';
UPDATE permissions SET name = 'إدارة عضويات المجتمع' WHERE key = 'clubs.members';
UPDATE permissions SET name = 'إدارة مجموعات الاهتمام' WHERE key = 'specializations.manage';
UPDATE permissions SET name = 'إدارة الفرق داخل المجموعات' WHERE key = 'groups.manage';
INSERT INTO role_permissions (role_id, permission_key)
SELECT r.id, p.k FROM roles r CROSS JOIN (VALUES ('members.classify'), ('plans.manage'), ('projects.manage')) p(k) WHERE r.key IN ('system_admin', 'platform_admin')
UNION ALL SELECT r.id, p.k FROM roles r CROSS JOIN (VALUES ('plans.manage'), ('projects.manage'), ('reports.view')) p(k) WHERE r.key IN ('club_manager', 'specialization_supervisor')
UNION ALL SELECT r.id, p.k FROM roles r CROSS JOIN (VALUES ('dashboard.view'), ('applications.view'), ('applications.review'), ('members.view'), ('members.manage'), ('members.classify'), ('clubs.members'), ('diagnostics.view_results'), ('reports.view')) p(k) WHERE r.key = 'membership_officer'
UNION ALL SELECT r.id, p.k FROM roles r CROSS JOIN (VALUES ('events.manage'), ('events.attendance'), ('content.manage'), ('announcements.manage')) p(k) WHERE r.key = 'event_coordinator'
UNION ALL SELECT r.id, 'specializations.manage' FROM roles r WHERE r.key = 'specialization_supervisor'
ON CONFLICT DO NOTHING;

-- 6) خطة تجريبية لمجموعة التقنية (للحسابات التجريبية فقط)
WITH sp AS (SELECT s.id, u.id AS sup FROM specializations s JOIN users u ON u.email = 'supervisor.ai@kayan.demo' WHERE s.name = 'التقنية والذكاء الاصطناعي' LIMIT 1),
pl AS (INSERT INTO group_plans (specialization_id, title, goal, start_date, end_date, status, created_by)
  SELECT id, 'خطة الفصل الأول', 'بناء مهارات البرمجة والذكاء الاصطناعي لدى الأعضاء عبر مشروعات تطبيقية', date '2026-09-01', date '2027-01-15', 'active', sup FROM sp
  WHERE NOT EXISTS (SELECT 1 FROM group_plans g WHERE g.specialization_id = sp.id) RETURNING id, created_by),
i1 AS (INSERT INTO plan_items (plan_id, kind, title, description, owner_user_id, start_date, end_date, kpi, status, progress, sort_order)
  SELECT id, 'initiative', 'مبادرة: مبرمج المستقبل', 'تأسيس مهارات البرمجة بلغة Python', created_by, date '2026-09-01', date '2026-11-30', 'إكمال 80% من الأعضاء للبرنامج', 'in_progress', 60, 1 FROM pl RETURNING id, plan_id, owner_user_id),
i2 AS (INSERT INTO plan_items (plan_id, kind, title, description, owner_user_id, start_date, end_date, kpi, status, progress, sort_order)
  SELECT id, 'initiative', 'مبادرة: مشروعات الذكاء الاصطناعي', 'تنفيذ مشروعات تطبيقية بفرق صغيرة', created_by, date '2026-11-01', date '2027-01-15', 'عرض 4 مشروعات في الملتقى', 'planned', 0, 2 FROM pl RETURNING id, plan_id, owner_user_id)
INSERT INTO plan_items (plan_id, parent_id, kind, title, owner_user_id, start_date, end_date, status, progress, sort_order)
SELECT plan_id, id, 'activity', 'برنامج أساسيات البرمجة (4 لقاءات)', owner_user_id, date '2026-11-20', date '2026-12-20', 'in_progress', 50, 1 FROM i1
UNION ALL SELECT plan_id, id, 'output', 'تسليم مشروع تطبيقي فردي', owner_user_id, date '2026-12-20', date '2026-12-31', 'planned', 0, 2 FROM i1
UNION ALL SELECT plan_id, id, 'project', 'تشكيل فرق المشروعات واختيار الأفكار', owner_user_id, date '2026-12-01', date '2026-12-15', 'planned', 0, 1 FROM i2
UNION ALL SELECT plan_id, id, 'milestone', 'عرض المشروعات في الملتقى', owner_user_id, date '2027-01-10', date '2027-01-10', 'planned', 0, 2 FROM i2;
