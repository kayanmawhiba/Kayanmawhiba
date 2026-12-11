import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/server/auth";
import { getAccess } from "@/server/rbac";
import { allowedClubs, parseFilters } from "@/server/services/analytics";
import { buildReport, REPORT_KEYS, type ReportKey } from "@/server/services/reports";
import { audit } from "@/server/audit";
import { toCsv } from "@/lib/utils";

/** GET /api/v1/reports/:kind?club=&spec=&range=&from=&to= → CSV (مقيد بنطاق صلاحية reports.view) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const access = await getAccess(user.id);
  if (!access.any("reports.view")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (!(REPORT_KEYS as readonly string[]).includes(kind)) return NextResponse.json({ error: "unknown report" }, { status: 404 });
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const clubs = allowedClubs(access, "reports.view");
  if (sp.club && clubs && !clubs.includes(sp.club)) return NextResponse.json({ error: "forbidden scope" }, { status: 403 });
  if (kind === "members" && !sp.range && !sp.from) sp.range = "36500"; // تقرير الأعضاء لا يتقيد بالفترة افتراضياً
  const r = await buildReport(kind as ReportKey, parseFilters(sp), clubs);
  const rows = r.rows.map((row) => Object.fromEntries(r.columns.map((c) => [c.label, row[c.key]])));
  await audit(user.id, "report.export", "report", kind, { filters: sp, rows: rows.length });
  return new NextResponse(toCsv(rows.length ? rows : [Object.fromEntries(r.columns.map((c) => [c.label, ""]))]), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="kayan-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
