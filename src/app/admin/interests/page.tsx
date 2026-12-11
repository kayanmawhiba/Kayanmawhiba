import { asc, sql } from "drizzle-orm";
import { requirePermission } from "@/server/rbac";
import { db, schema } from "@/server/db";
import { Card, PageHeader, TableWrap } from "@/components/ui";
import { LookupTable } from "@/components/admin/lookup-table";

export const metadata = { title: "مجالات الاهتمام" };

export default async function InterestsAdmin() {
  await requirePermission("settings.manage");
  const [rows, stats] = await Promise.all([
    db.select().from(schema.interests).orderBy(asc(schema.interests.sortOrder)),
    db.execute<{ id: string; name: string; fav: number; explore: number; diag: number; groups: number; group_names: string | null }>(sql`
      select i.id, i.name,
        (select count(*)::int from member_interests mi where mi.interest_id = i.id and mi.kind = 'interest') fav,
        (select count(*)::int from member_interests mi where mi.interest_id = i.id and mi.kind = 'explore') explore,
        (select count(*)::int from member_interests mi where mi.interest_id = i.id and mi.source = 'diagnostic') diag,
        (select count(*)::int from specialization_interests si where si.interest_id = i.id) groups,
        (select string_agg(s.name, '، ') from specialization_interests si join specializations s on s.id = si.specialization_id where si.interest_id = i.id) group_names
      from interests i order by i.sort_order`),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="مجالات الاهتمام" subtitle="اهتمامات عامة يحددها العضو أو يكشفها التشخيص. اختيار العضو لمجال لا يعني عضويته في أي مجموعة اهتمام." />
      <Card title="قائمة المجالات">
        <LookupTable entity="interests" rows={rows} cols={[{ key: "name", label: "الاسم" }, { key: "category", label: "التصنيف" }, { key: "icon", label: "أيقونة", dir: "ltr", width: "120px" }, { key: "sortOrder", label: "ترتيب", type: "number", width: "90px" }, { key: "active", label: "نشط", type: "bool", width: "60px" }]} />
        <p className="mt-3 text-xs text-muted">أسماء الأيقونات من مكتبة Lucide بالإنجليزية (مثل Cpu، Atom، Palette). ربط المجالات بمجموعات الاهتمام يتم من إعدادات كل مجموعة، وأوزان التشخيص من «الاختبارات التشخيصية».</p>
      </Card>
      <Card title="مؤشرات الاهتمام لدى الأعضاء">
        <TableWrap><table className="table"><thead><tr><th>المجال</th><th>يميلون إليه</th><th>يرغبون في استكشافه</th><th>مكتشف من التشخيص</th><th>مجموعات مرتبطة</th></tr></thead><tbody>
          {stats.rows.map((r) => <tr key={r.id}><td className="font-semibold">{r.name}</td><td className="tabular-nums">{r.fav}</td><td className="tabular-nums">{r.explore}</td><td className="tabular-nums">{r.diag}</td><td className="text-xs">{r.groups ? r.group_names : <span className="text-amber-600">لا توجد مجموعة مرتبطة</span>}</td></tr>)}
        </tbody></table></TableWrap>
      </Card>
    </div>
  );
}
