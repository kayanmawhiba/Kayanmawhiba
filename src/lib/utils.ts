import clsx, { type ClassValue } from "clsx";

export const cn = (...v: ClassValue[]) => clsx(v);

export function ageFrom(birthDate: string | Date | null | undefined, at: Date = new Date()): number | null {
  if (!birthDate) return null;
  const b = typeof birthDate === "string" ? new Date(birthDate + (birthDate.length === 10 ? "T00:00:00" : "")) : birthDate;
  if (isNaN(b.getTime())) return null;
  let age = at.getFullYear() - b.getFullYear();
  const m = at.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && at.getDate() < b.getDate())) age--;
  return age;
}

const TZ = "Asia/Riyadh";
export function fmtDate(d: Date | string | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: TZ, ...opts }).format(date);
}
export const fmtDateTime = (d: Date | string | null | undefined) => fmtDate(d, { dateStyle: "medium", timeStyle: "short" });
export const fmtTime = (d: Date | string | null | undefined) => fmtDate(d, { timeStyle: "short" });

/** تحويل قيمة datetime-local (بتوقيت الرياض) إلى Date */
export function parseLocalDateTime(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v.length === 16 ? `${v}:00+03:00` : v);
  return isNaN(d.getTime()) ? null : d;
}
/** Date → قيمة datetime-local بتوقيت الرياض */
export function toLocalInput(d: Date | string | null | undefined) {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  const shifted = new Date(date.getTime() + 3 * 3600_000);
  return shifted.toISOString().slice(0, 16);
}

export function minutesBetween(a?: Date | null, b?: Date | null) {
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 60000);
}

export function slugify(s: string) {
  const base = s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
  return base || "item";
}

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("");

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}
