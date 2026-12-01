import { NextRequest } from "next/server";
import sharp from "sharp";

import { saveImage } from "@/features/admin/catalog-store";
import { adminGate, privateJson } from "@/features/admin/http";

export const runtime = "nodejs";

const maxBytes = 4_000_000;
const formats = new Set(["jpeg", "png", "webp", "avif"]);
const mimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export async function POST(request: NextRequest) {
  const denied = adminGate(request, true);
  if (denied) return denied;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !file.size || file.size > maxBytes)
      return privateJson({ error: "Выберите фото размером до 4 МБ" }, 400);
    if (file.type && !mimeTypes.has(file.type))
      return privateJson({ error: "Поддерживаются JPG, PNG, WebP и AVIF" }, 400);
    const source = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 40_000_000,
      failOn: "error",
    });
    const metadata = await source.metadata();
    if (!metadata.format || !formats.has(metadata.format) || (metadata.pages ?? 1) > 1)
      return privateJson({ error: "Поддерживаются фотографии без анимации" }, 400);
    const optimized = await source
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 92, effort: 4 })
      .toBuffer();
    if (optimized.byteLength > maxBytes)
      return privateJson({ error: "После обработки фото больше 4 МБ" }, 400);
    const id = await saveImage(optimized);
    return privateJson({ url: `/api/catalog-image/${id}` });
  } catch {
    return privateJson({ error: "Не удалось загрузить фотографию" }, 422);
  }
}
