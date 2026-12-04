import { NextRequest } from "next/server";
import { z } from "zod";

import {
  getActiveCatalog,
  getDraft,
  getImage,
  imageUrlKey,
  missingCatalogImage,
  replaceActiveCatalog,
  replaceDraft,
} from "@/features/admin/catalog-store";
import { adminGate, privateJson } from "@/features/admin/http";
import { applyProductEdit, InvalidProductEditError, productEditSchema } from "@/features/admin/product-edit";
import type { ImportedProduct } from "@/lib/commerce/importers/toolor-product-schema";

export const runtime = "nodejs";

const requestSchema = z.object({
  scope: z.enum(["draft", "published"]),
  version: z.string().min(1),
  edit: productEditSchema,
});
const deleteSchema = requestSchema.pick({ scope: true, version: true });

type Context = { params: Promise<{ id: string }> };

function skuTaken(
  products: ImportedProduct[],
  editedIndex: number,
  edited: ImportedProduct,
) {
  const otherSkus = new Set(products.flatMap((product, index) =>
    index === editedIndex ? [] : product.variants.map((variant) =>
      variant.sku.toLocaleUpperCase("en-US"),
    ),
  ));
  return edited.variants.some((variant) =>
    otherSkus.has(variant.sku.toLocaleUpperCase("en-US")),
  );
}

export async function GET(request: NextRequest, context: Context) {
  const denied = adminGate(request);
  if (denied) return denied;
  const { id } = await context.params;
  const scope = request.nextUrl.searchParams.get("scope");
  try {
    if (scope === "draft") {
      const current = await getDraft();
      const product = current?.draft.catalog.products.find((item) => item.id === id);
      if (!current || !product)
        return privateJson({ error: "Товар в черновике не найден" }, 404);
      return privateJson({
        scope,
        version: current.etag,
        product,
        images: product.images.map((image) => {
          const prepared = current.draft.prepared[imageUrlKey(image.url)];
          return {
            id: image.id,
            displayUrl: image.url.startsWith("/")
              ? image.url
              : prepared && prepared !== missingCatalogImage
                ? `/api/catalog-image/${prepared}`
                : null,
          };
        }),
      });
    }
    if (scope !== "published")
      return privateJson({ error: "Выберите каталог" }, 400);
    const current = await getActiveCatalog();
    const product = current?.catalog.products.find((item) => item.id === id);
    if (!current || !product)
      return privateJson({ error: "Опубликованный товар не найден" }, 404);
    return privateJson({
      scope,
      version: current.active.id,
      product,
      images: product.images.map((image) => ({
        id: image.id,
        displayUrl: image.url,
      })),
    });
  } catch {
    return privateJson({ error: "Не удалось открыть товар" }, 503);
  }
}

export async function PUT(request: NextRequest, context: Context) {
  const denied = adminGate(request, true);
  if (denied) return denied;
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return privateJson({ error: "Проверьте заполнение полей товара" }, 400);
  const { id } = await context.params;
  const { scope, version, edit } = parsed.data;
  try {
    for (const url of edit.newImageUrls) {
      if (!(await getImage(url.slice(-64))))
        return privateJson({ error: "Загруженная фотография не найдена" }, 400);
    }
    if (scope === "draft") {
      const current = await getDraft();
      if (!current || current.etag !== version)
        return privateJson({ error: "Черновик изменился. Обновите редактор." }, 409);
      const index = current.draft.catalog.products.findIndex((item) => item.id === id);
      if (index < 0) return privateJson({ error: "Товар не найден" }, 404);
      const products = [...current.draft.catalog.products];
      products[index] = applyProductEdit(products[index], edit);
      if (skuTaken(products, index, products[index]))
        return privateJson({ error: "Артикул уже используется другим товаром" }, 400);
      const imageUrls = [...new Set(products.flatMap((product) =>
        product.images.map((image) => image.url).filter((url) => url.startsWith("https://")),
      ))];
      const next = {
        ...current.draft,
        catalog: { ...current.draft.catalog, products },
        imageUrls,
      };
      if (!(await replaceDraft(next, current.etag)))
        return privateJson({ error: "Черновик изменился. Обновите редактор." }, 409);
      return privateJson({ ok: true });
    }
    const current = await getActiveCatalog();
    if (!current || current.active.id !== version)
      return privateJson({ error: "Каталог изменился. Обновите редактор." }, 409);
    const pendingDraft = await getDraft();
    if (pendingDraft && (
      pendingDraft.draft.id !== current.active.draftId ||
      pendingDraft.etag !== current.active.draftEtag ||
      pendingDraft.draft.imageUrls.some((url) =>
        !pendingDraft.draft.prepared[imageUrlKey(url)],
      )
    ))
      return privateJson({ error: "Сначала завершите работу с черновиком каталога." }, 409);
    const index = current.catalog.products.findIndex((item) => item.id === id);
    if (index < 0) return privateJson({ error: "Товар не найден" }, 404);
    const products = [...current.catalog.products];
    products[index] = applyProductEdit(products[index], edit);
    if (skuTaken(products, index, products[index]))
      return privateJson({ error: "Артикул уже используется другим товаром" }, 400);
    if (!(await replaceActiveCatalog({ ...current.catalog, products }, version)))
      return privateJson({ error: "Каталог изменился. Обновите редактор." }, 409);
    return privateJson({ ok: true });
  } catch (error: unknown) {
    return privateJson({
      error: error instanceof Error ? error.message : "Не удалось сохранить товар",
    }, error instanceof InvalidProductEditError ? 400 : 503);
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  const denied = adminGate(request, true);
  if (denied) return denied;
  const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return privateJson({ error: "Запрос на удаление некорректен" }, 400);
  const { id } = await context.params;
  const { scope, version } = parsed.data;
  try {
    if (scope === "draft") {
      const current = await getDraft();
      if (!current || current.etag !== version)
        return privateJson({ error: "Черновик изменился. Обновите страницу." }, 409);
      if (!current.draft.catalog.products.some((product) => product.id === id))
        return privateJson({ error: "Товар не найден" }, 404);
      const products = current.draft.catalog.products.filter((product) => product.id !== id);
      const imageUrls = [...new Set(products.flatMap((product) =>
        product.images.map((image) => image.url).filter((url) => url.startsWith("https://")),
      ))];
      if (!(await replaceDraft({
        ...current.draft,
        catalog: { ...current.draft.catalog, products },
        imageUrls,
      }, current.etag)))
        return privateJson({ error: "Черновик изменился. Обновите страницу." }, 409);
      return privateJson({ ok: true });
    }

    const current = await getActiveCatalog();
    if (!current || current.active.id !== version)
      return privateJson({ error: "Каталог изменился. Обновите страницу." }, 409);
    const pendingDraft = await getDraft();
    if (pendingDraft && (
      pendingDraft.draft.id !== current.active.draftId ||
      pendingDraft.etag !== current.active.draftEtag ||
      pendingDraft.draft.imageUrls.some((url) =>
        !pendingDraft.draft.prepared[imageUrlKey(url)],
      )
    ))
      return privateJson({ error: "Сначала завершите работу с черновиком каталога." }, 409);
    if (!current.catalog.products.some((product) => product.id === id))
      return privateJson({ error: "Товар не найден" }, 404);
    const products = current.catalog.products.filter((product) => product.id !== id);
    if (!(await replaceActiveCatalog({ ...current.catalog, products }, version)))
      return privateJson({ error: "Каталог изменился. Обновите страницу." }, 409);
    return privateJson({ ok: true });
  } catch {
    return privateJson({ error: "Не удалось удалить товар" }, 503);
  }
}
