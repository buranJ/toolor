import { NextRequest } from "next/server";

import {
  getDraft,
  imageUrlKey,
  missingCatalogImage,
  publishDraft,
} from "@/features/admin/catalog-store";
import { adminGate, privateJson } from "@/features/admin/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const denied = adminGate(request, true);
  if (denied) return denied;
  try {
    const current = await getDraft();
    if (!current) return privateJson({ error: "Черновик не найден" }, 404);
    const pending = current.draft.imageUrls.filter(
      (url) => !current.draft.prepared[imageUrlKey(url)],
    );
    const omittedPhotos = current.draft.imageUrls.filter((url) => {
      const id = current.draft.prepared[imageUrlKey(url)];
      return !id || id === missingCatalogImage;
    }).length;
    const published = {
      ...current.draft,
      catalog: {
        ...current.draft.catalog,
        products: current.draft.catalog.products.map((product) => ({
          ...product,
          images: product.images.flatMap((image) => {
            if (
              image.url.startsWith("/media/products/") ||
              /^\/api\/catalog-image\/[a-f0-9]{64}$/.test(image.url)
            ) return [image];
            const id = current.draft.prepared[imageUrlKey(image.url)];
            if (!id || id === missingCatalogImage) return [];
            return [
              {
                ...image,
                url: `/api/catalog-image/${id}`,
                status: "reachable" as const,
                httpStatus: 200,
              },
            ];
          }),
        })),
      },
    };
    await publishDraft(published, current.etag);
    return privateJson({
      ok: true,
      productCount: published.catalog.products.length,
      unpreparedPhotos: pending.length,
      omittedPhotos,
    });
  } catch (error: unknown) {
    return privateJson(
      {
        error: error instanceof Error ? error.message : "Публикация не удалась",
      },
      503,
    );
  }
}
