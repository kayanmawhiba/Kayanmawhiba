import { asc, inArray } from "drizzle-orm";
import { db, schema } from "../db";
import type { Access } from "../rbac";
import type { Permission } from "../permissions";

/** قوائم الأندية/المجالات/المجموعات التي يملك المستخدم صلاحية عليها (لعرضها في القوائم المنسدلة) */
export async function scopedLists(access: Access, perm: Permission) {
  const s = access.scope(perm);
  const [clubs, specs, groups] = await Promise.all([
    db.select({ id: schema.clubs.id, name: schema.clubs.name, kind: schema.clubs.kind }).from(schema.clubs).orderBy(asc(schema.clubs.sortOrder)),
    db.select({ id: schema.specializations.id, name: schema.specializations.name, clubId: schema.specializations.clubId }).from(schema.specializations).orderBy(asc(schema.specializations.sortOrder)),
    db.select({ id: schema.groups.id, name: schema.groups.name }).from(schema.groups).orderBy(asc(schema.groups.name)),
  ]);
  if (s.all) return { clubs, specs, groups, all: true };
  return {
    clubs: clubs.filter((c) => s.clubIds.has(c.id)),
    specs: specs.filter((x) => s.specIds.has(x.id)),
    groups: groups.filter((g) => s.groupIds.has(g.id)),
    all: false,
  };
}
export { inArray };

/** اسم مقروء لنطاق (منصة/نادٍ/مجال/مجموعة) */
export function scopeName(lists: { clubs: { id: string; name: string }[]; specs: { id: string; name: string }[]; groups: { id: string; name: string }[] }, type: string, id: string | null) {
  if (type === "platform" || !id) return "المنصة كاملة";
  const src = type === "club" ? lists.clubs : type === "specialization" ? lists.specs : lists.groups;
  return src.find((x) => x.id === id)?.name ?? "—";
}

/** شرط SQL لتقييد السجلات ذات (scope_type, scope_id) بنطاق صلاحيات المستخدم */
export function scopeFilterIds(lists: { clubs: { id: string }[]; specs: { id: string }[]; groups: { id: string }[]; all: boolean }) {
  return lists.all ? null : [...lists.clubs, ...lists.specs, ...lists.groups].map((x) => x.id);
}
