import { NextRequest } from "next/server";

import {
  getDraft,
  imageUrlKey,
  missingCatalogImage,
  replaceDraft,
  saveImage,
} from "@/features/admin/catalog-store";
import { adminGate, privateJson } from "@/features/admin/http";
import {
  MissingCatalogImageError,
  prepareCatalogImage,
} from "@/features/admin/image-import";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const denied = adminGate(request, true);
  if (denied) return denied;
  try {
    const current = await getDraft();
    if (!current)
      return privateJson({ error: "Сначала загрузите таблицу" }, 404);
    const pending = current.draft.imageUrls
      .filter((url) => !current.draft.prepared[imageUrlKey(url)])
      .slice(0, 3);
    if (!pending.length)
      return privateJson({
        done: true,
        prepared: current.draft.imageUrls.length,
        skipped: current.draft.imageUrls.filter(
          (url) =>
            current.draft.prepared[imageUrlKey(url)] === missingCatalogImage,
        ).length,
        total: current.draft.imageUrls.length,
      });
    const results = await Promise.all(
      pending.map(async (url) => {
        const key = imageUrlKey(url);
        let image: Uint8Array;
        try {
          image = await prepareCatalogImage(url);
        } catch (error: unknown) {
          if (error instanceof MissingCatalogImageError)
            return { kind: "ready", key, id: missingCatalogImage } as const;
          return { kind: "source-failed", key, url } as const;
        }
        try {
          return { kind: "ready", key, id: await saveImage(image) } as const;
        } catch {
          return { kind: "storage-failed" } as const;
        }
      }),
    );
    const entries = results
      .filter((result) => result.kind === "ready")
      .map((result) => [result.key, result.id] as const);
    const next = entries.length
      ? {
          ...current.draft,
          prepared: {
            ...current.draft.prepared,
            ...Object.fromEntries(entries),
          },
        }
      : current.draft;
    if (entries.length && !(await replaceDraft(next, current.etag)))
      return privateJson(
        { error: "Черновик изменился. Обновите страницу." },
        409,
      );
    const prepared = next.imageUrls.filter(
      (url) => next.prepared[imageUrlKey(url)],
    ).length;
    const skipped = next.imageUrls.filter(
      (url) => next.prepared[imageUrlKey(url)] === missingCatalogImage,
    ).length;
    if (results.some((result) => result.kind === "storage-failed"))
      return privateJson(
        { error: "Не удалось сохранить фотографию. Повторите подготовку." },
        503,
      );
    const failed = results.find((result) => result.kind === "source-failed");
    return privateJson({
      done: !failed && prepared === next.imageUrls.length,
      prepared,
      skipped,
      total: next.imageUrls.length,
      ...(failed
        ? {
            failed: {
              key: failed.key,
              products: next.catalog.products
                .filter((product) =>
                  product.images.some((image) => image.url === failed.url),
                )
                .map((product) => product.name)
                .slice(0, 3),
            },
          }
        : {}),
    });
  } catch (error: unknown) {
    return privateJson(
      {
        error:
          error instanceof Error
            ? error.message
            : "Фото не удалось подготовить",
      },
      422,
    );
  }
}
