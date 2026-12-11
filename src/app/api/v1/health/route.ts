import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import { json } from "../_lib";
export async function GET() {
  try { await db.execute(sql`select 1`); return json({ ok: true, db: "up" }); } catch { return json({ ok: false, db: "down" }, 503); }
}
