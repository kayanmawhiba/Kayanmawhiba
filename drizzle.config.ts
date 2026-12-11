import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // بادئة زمنية للترحيلات الجديدة حتى تُرتَّب بعد الترحيلات المطبّقة على Netlify DB
  migrations: { prefix: "timestamp" },
  dbCredentials: { url: process.env.DATABASE_URL! },
});
