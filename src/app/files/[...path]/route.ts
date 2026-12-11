import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser } from "@/server/auth";
import { uploadRoot } from "@/server/uploads";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };

/** الملفات المرفوعة محمية: لا تُعرض إلا للمستخدمين المسجلين */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401 });
  const parts = (await params).path;
  const root = uploadRoot();
  const abs = path.resolve(root, ...parts);
  if (!abs.startsWith(root + path.sep)) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(abs);
    const ext = abs.split(".").pop() ?? "";
    return new Response(data, { headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff", ...(TYPES[ext]?.startsWith("image/") ? {} : { "Content-Disposition": "attachment" }),
    } });
  } catch { return new Response("Not found", { status: 404 }); }
}
