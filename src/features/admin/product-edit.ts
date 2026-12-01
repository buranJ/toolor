import { z } from "zod";

import type { ImportedProduct } from "@/lib/commerce/importers/toolor-product-schema";

export const productEditSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(5000),
  productType: z.string().trim().min(1).max(120),
  categoryId: z.enum([
    "category-men",
    "category-women",
    "category-accessories",
    "category-unisex",
  ]),
  gender: z.enum(["men", "women", "unisex", "unknown"]),
  collectionName: z.string().trim().max(160),
  material: z.string().trim().max(1000),
  care: z.string().trim().max(2000),
  modelInformation: z.string().trim().max(2000),
  imageIds: z.array(z.string().min(1)).max(30),
  newImageUrls: z.array(z.string().regex(/^\/api\/catalog-image\/[a-f0-9]{64}$/)).max(30),
  variants: z.array(z.object({
    id: z.string().min(1),
    title: z.string().trim().min(1).max(160),
    sku: z.string().trim().min(1).max(100),
    size: z.string().trim().max(80),
    color: z.string().trim().max(80),
    priceStatus: z.enum(["known", "unknown"]),
    amount: z.number().int().nonnegative().max(100_000_000),
    discountAmount: z.number().int().nonnegative().max(100_000_000).nullable(),
  })).min(1).max(1000),
});

export type ProductEdit = z.infer<typeof productEditSchema>;

export class InvalidProductEditError extends Error {}

export function applyProductEdit(product: ImportedProduct, edit: ProductEdit) {
  const oldImages = new Map(product.images.map((image) => [image.id, image]));
  const imageIds = new Set(edit.imageIds);
  const newUrls = new Set(edit.newImageUrls);
  const variantIds = new Set(edit.variants.map((variant) => variant.id));
  const skus = new Set(edit.variants.map((variant) => variant.sku.toLocaleUpperCase("en-US")));
  if (
    imageIds.size !== edit.imageIds.length ||
    edit.imageIds.some((id) => !oldImages.has(id)) ||
    newUrls.size !== edit.newImageUrls.length ||
    edit.imageIds.length + edit.newImageUrls.length > 30 ||
    variantIds.size !== edit.variants.length ||
    skus.size !== edit.variants.length ||
    variantIds.size !== product.variants.length ||
    product.variants.some((variant) => !variantIds.has(variant.id)) ||
    edit.variants.some((variant) =>
      variant.priceStatus === "known"
        ? variant.amount === 0
        : variant.amount !== 0 || variant.discountAmount !== null,
    )
  ) {
    throw new InvalidProductEditError("Данные товара некорректны. Обновите редактор.");
  }

  const prices = new Map(edit.variants.map((variant) => [variant.id, variant]));
  const variants = product.variants.map((variant) => {
    const updated = prices.get(variant.id);
    if (!updated) throw new InvalidProductEditError("Вариант товара не найден.");
    return {
      ...variant,
      title: updated.title,
      sku: updated.sku,
      options: {
        ...Object.fromEntries(Object.entries(variant.options).filter(([key]) => key !== "size" && key !== "color")),
        ...(updated.size ? { size: updated.size } : {}),
        ...(updated.color ? { color: updated.color } : {}),
      },
      priceStatus: updated.priceStatus,
      price: { amount: updated.amount, currencyCode: "KGS" as const },
      discountAmount: updated.discountAmount === null
        ? undefined
        : { amount: updated.discountAmount, currencyCode: "KGS" as const },
    };
  });
  const colors = [...new Set(edit.variants.map((variant) => variant.color).filter(Boolean))];
  const sizes = [...new Set(edit.variants.map((variant) => variant.size).filter(Boolean))];
  const knownPrices = variants
    .filter((variant) => variant.priceStatus === "known")
    .map((variant) => variant.price.amount);
  const images = [
    ...edit.imageIds.map((id) => {
      const image = oldImages.get(id);
      if (!image) throw new InvalidProductEditError("Фотография товара не найдена.");
      return image;
    }),
    ...edit.newImageUrls.map((url) => ({
      id: `admin-${url.slice(-64)}`,
      url,
      alt: edit.name,
      status: "reachable" as const,
      httpStatus: 200,
    })),
  ].map((image, index) => ({
    ...image,
    alt: `${edit.name}, изображение ${index + 1}`,
  }));
  const fallbacks = new Set(product.fallbacks);
  if (edit.description) fallbacks.delete("description-missing");
  else fallbacks.add("description-missing");
  if (images.length) fallbacks.delete("images-missing");
  else fallbacks.add("images-missing");
  if (knownPrices.length === variants.length) fallbacks.delete("price-missing");
  else fallbacks.add("price-missing");
  if (sizes.length) fallbacks.delete("size-missing");
  else fallbacks.add("size-missing");
  if (colors.length) fallbacks.delete("color-missing");
  else fallbacks.add("color-missing");
  const discounts = variants
    .map((variant) => variant.discountAmount?.amount)
    .filter((amount): amount is number => amount !== undefined);

  return {
    ...product,
    name: edit.name,
    description: edit.description,
    productType: edit.productType,
    categoryId: edit.categoryId,
    gender: edit.gender,
    collectionName: edit.collectionName || undefined,
    material: edit.material || undefined,
    care: edit.care || undefined,
    modelInformation: edit.modelInformation || undefined,
    images,
    variants,
    colors,
    sizes,
    priceStatus: knownPrices.length ? "known" as const : "unknown" as const,
    price: { amount: knownPrices.length ? Math.min(...knownPrices) : 0, currencyCode: "KGS" as const },
    discountAmount: discounts.length
      ? { amount: Math.min(...discounts), currencyCode: "KGS" as const }
      : undefined,
    tags: [...new Set([edit.productType, edit.collectionName, ...colors].filter(Boolean))],
    fallbacks: [...fallbacks],
  };
}
