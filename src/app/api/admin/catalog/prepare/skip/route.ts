import { NextRequest } from "next/server";

import {
  getDraft,
  imageUrlKey,
  missingCatalogImage,
  replaceDraft,
} from "@/features/admin/catalog-store";
import { adminGate, privateJson } from "@/features/admin/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const denied = adminGate(request, true);
  if (denied) return denied;
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return privateJson({ error: "Ожидались данные JSON" }, 415);

  const raw: unknown = await request.json().catch(() => null);
  const key =
    raw &&
    typeof raw === "object" &&
    "key" in raw &&
    typeof raw.key === "string" &&
    /^[a-f0-9]{64}$/.test(raw.key)
      ? raw.key
      : null;
  if (!key) return privateJson({ error: "Фотография не найдена" }, 400);

  try {
    const current = await getDraft();
    if (!current)
      return privateJson({ error: "Сначала загрузите таблицу" }, 404);
    if (
      !current.draft.imageUrls.some((url) => imageUrlKey(url) === key) ||
      current.draft.prepared[key]
    )
      return privateJson(
        { error: "Фотография уже обработана. Обновите страницу." },
        409,
      );

    const next = {
      ...current.draft,
      prepared: { ...current.draft.prepared, [key]: missingCatalogImage },
    };
    if (!(await replaceDraft(next, current.etag)))
      return privateJson(
        { error: "Черновик изменился. Обновите страницу." },
        409,
      );
    return privateJson({ ok: true });
  } catch {
    return privateJson({ error: "Не удалось пропустить фотографию" }, 503);
  }
}
