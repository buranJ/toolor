import { NextRequest } from "next/server";

import { adminGate, privateJson } from "@/features/admin/http";
import { defaultHomepageCover, homepageCoverSlots, uploadedCoverUrl } from "@/data/homepage-cover-slots";
import {
  getActiveCatalog,
  getCategoryMosaicImages,
  getDraft,
  imageUrlKey,
  missingCatalogImage,
} from "@/features/admin/catalog-store";
import { getDictionary } from "@/i18n";
import { commerce } from "@/lib/commerce";
import { loadPublishedCatalog } from "@/lib/commerce/catalog-data";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const denied = adminGate(request);
  if (denied) return denied;
  try {
    const [active, draftRecord, catalog, categoryImages, homeProducts] = await Promise.all([
      getActiveCatalog(),
      getDraft(),
      loadPublishedCatalog(),
      getCategoryMosaicImages(),
      commerce.getProducts({ pageSize: 2_000 }),
    ]);
    const draft = draftRecord?.draft;
    const hasPendingPhotos = draft?.imageUrls.some(
      (url) => !draft.prepared[imageUrlKey(url)],
    );
    const alreadyPublished =
      draft &&
      (draft.id === active?.active.id ||
        (draft.id === active?.active.draftId &&
          draftRecord?.etag === active?.active.draftEtag));
    const visibleDraft =
      draft && (hasPendingPhotos || !alreadyPublished) ? draft : null;
    return privateJson({
      active: active?.active ?? null,
      products: catalog.products.map((product) => ({
        id: product.id,
        name: product.name,
        slug: product.slug,
        sku: product.variants.map((variant) => variant.sku).join(", "),
        image: product.images[0]?.url ?? null,
        price: product.price.amount,
        featured: product.featured,
        collectionName: product.collectionName ?? null,
      })),
      collections: catalog.collections.map((collection) => ({
        id: collection.id,
        name: collection.name,
        count: collection.productIds.length,
      })),
      priorities: {
        productIds: catalog.productOrder,
        collectionIds: catalog.collectionOrder,
      },
      categoryTiles: homepageCoverSlots.map((slot) => {
        const customId = categoryImages[slot.key] ?? null;
        const fallbackUrl = defaultHomepageCover(slot.key, homeProducts.items);
        return {
          key: slot.key,
          group: slot.group,
          label: getDictionary("ru").admin.homepageCoverLabels[slot.key],
          image: customId ? uploadedCoverUrl(categoryImages, slot.key) : fallbackUrl,
          custom: Boolean(customId),
        };
      }),
      draft: visibleDraft
        ? {
            id: visibleDraft.id,
            version: draftRecord?.etag,
            createdAt: visibleDraft.createdAt,
            workbook: visibleDraft.catalog.source.workbook,
            productCount: visibleDraft.catalog.products.length,
            variantCount: visibleDraft.catalog.products.reduce(
              (sum, product) => sum + product.variants.length,
              0,
            ),
            imageCount: visibleDraft.imageUrls.length,
            preparedCount: visibleDraft.imageUrls.filter(
              (url) => visibleDraft.prepared[imageUrlKey(url)],
            ).length,
            skippedCount: visibleDraft.imageUrls.filter(
              (url) =>
                visibleDraft.prepared[imageUrlKey(url)] === missingCatalogImage,
            ).length,
            sample: visibleDraft.catalog.products
              .slice(0, 12)
              .map((product) => product.name),
            preview: visibleDraft.catalog.products.map((product) => ({
              id: product.id,
              name: product.name,
              sku: product.source.originalSkus.join(", "),
              variants: product.variants.length,
            })),
          }
        : null,
    });
  } catch {
    return privateJson({ error: "Не удалось прочитать каталог" }, 503);
  }
}
