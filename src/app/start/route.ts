import { NextResponse, type NextRequest } from "next/server";
import { currentAccess } from "@/server/rbac";
import { homeFor } from "@/server/services/club-workspace";

/** يوجّه المستخدم إلى مساحته الأساسية حسب دوره */
export async function GET(req: NextRequest) {
  const ctx = await currentAccess();
  const to = ctx ? await homeFor(ctx.access) : "/login";
  return NextResponse.redirect(new URL(to, req.url));
}
