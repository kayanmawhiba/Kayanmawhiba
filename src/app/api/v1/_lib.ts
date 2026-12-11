import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth";
export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function apiUser() {
  const u = await getCurrentUser();
  return u;
}
