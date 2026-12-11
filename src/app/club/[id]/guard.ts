import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { currentAccess } from "@/server/rbac";
import { db, schema } from "@/server/db";

/** يتحقق أن المستخدم يدير هذا النادي (أو مدير منصة) ويعيد النادي */
export const requireClub = cache(async (id: string) => {
  const ctx = await currentAccess();
  if (!ctx) redirect("/login");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  if (!ctx.access.can("clubs.members", { clubId: id })) redirect("/app");
  const [club] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, id));
  if (!club) notFound();
  return { ...ctx, club };
});
