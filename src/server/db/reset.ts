import "dotenv/config";
import { Pool } from "pg";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("refusing to reset in production");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;");
  await pool.end();
  console.log("✓ database reset");
}
main().catch((e) => { console.error(e); process.exit(1); });
