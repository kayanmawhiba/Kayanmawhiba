import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { __kayanPool?: Pool };

const pool =
  globalForDb.__kayanPool ??
  new Pool({
    // محلياً: DATABASE_URL — على Netlify: NETLIFY_DB_URL يُضبط تلقائياً لقاعدة Netlify DB
    connectionString: process.env.DATABASE_URL ?? process.env.NETLIFY_DB_URL,
    // على الاستضافة السحابية (Serverless) يكفي عدد صغير من الاتصالات لكل نسخة، مع مُجمِّع اتصالات القاعدة
    max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    idleTimeoutMillis: 10_000,
    // قواعد البيانات المُدارة (Supabase) تتطلب اتصالاً مشفراً
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
if (process.env.NODE_ENV !== "production") globalForDb.__kayanPool = pool;

export const db = drizzle(pool, { schema });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export { schema, pool };
