import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser } from "@/server/auth";
import { uploadRoot } from "@/server/uploads";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };

/** الملفات المرفوعة محمية: لا تُعرض إلا للمستخدمين المسجلين */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401 });
  const parts = (await params).path;
  const headers = (ext: string) => ({
    "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": "private, max-age=86400",
    "X-Content-Type-Options": "nosniff", ...(TYPES[ext]?.startsWith("image/") ? {} : { "Content-Disposition": "attachment" }),
  });
  // الملفات المخزنة في قاعدة البيانات: /files/<uuid>.<ext>
  const m = parts.length === 1 ? parts[0].match(/^([0-9a-f-]{36})\.([a-z]+)$/) : null;
  if (m) {
    const [f] = await db.select().from(schema.storedFiles).where(eq(schema.storedFiles.id, m[1]));
    if (!f || f.ext !== m[2]) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(f.data), { headers: headers(f.ext) });
  }
  const root = uploadRoot();
  const abs = path.resolve(root, ...parts);
  if (!abs.startsWith(root + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(abs);
    const ext = abs.split(".").pop() ?? "";
    return new Response(data, { headers: headers(ext) });
  } catch { return new Response("Not found", { status: 404 }); }
}
