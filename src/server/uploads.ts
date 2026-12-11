import path from "node:path";
import { db, schema } from "./db";
import { AppError } from "./services/applications";
import { getSettings } from "./services/settings";

const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};
// التحقق من البصمة الفعلية للملف وليس الامتداد فقط
const MAGIC: Record<string, number[]> = { jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], gif: [0x47, 0x49, 0x46], pdf: [0x25, 0x50, 0x44, 0x46], docx: [0x50, 0x4b], pptx: [0x50, 0x4b], xlsx: [0x50, 0x4b] };

/** مجلد الملفات القديمة المحفوظة على القرص (للتوافق مع النسخ المحلية السابقة) */
export const uploadRoot = () => path.resolve(process.env.UPLOAD_DIR ?? "./uploads");

export async function saveUpload(file: File | null, opts: { imagesOnly?: boolean } = {}) {
  if (!file || file.size === 0) return null;
  const s = await getSettings();
  const max = Number(s.max_upload_mb) * 1024 * 1024;
  if (file.size > max) throw new AppError(`حجم الملف يتجاوز ${s.max_upload_mb} ميجابايت`);
  const ext = ALLOWED[file.type];
  if (!ext || (opts.imagesOnly && !file.type.startsWith("image/"))) throw new AppError("نوع الملف غير مسموح");
  const buf = Buffer.from(await file.arrayBuffer());
  const magic = MAGIC[ext];
  if (magic && !magic.every((b, i) => buf[i] === b)) throw new AppError("محتوى الملف لا يطابق نوعه");
  if (ext === "webp" && buf.subarray(8, 12).toString() !== "WEBP") throw new AppError("محتوى الملف لا يطابق نوعه");
  const [row] = await db.insert(schema.storedFiles).values({ ext, mime: file.type, name: file.name.slice(0, 200), size: buf.length, data: buf }).returning({ id: schema.storedFiles.id });
  return { url: `/files/${row.id}.${ext}`, name: file.name.slice(0, 120), type: file.type };
}
