import { describe, expect, it } from "vitest";

import generatedCatalog from "@/data/toolor-products.generated.json";
import { generatedProductFileSchema } from "@/lib/commerce/importers/toolor-product-schema";

import { applyProductEdit, productEditSchema } from "./product-edit";

const product = generatedProductFileSchema.parse(generatedCatalog).products[0];

function edit() {
  return productEditSchema.parse({
    name: "Исправленное название",
    description: "Проверенное описание",
    productType: product.productType,
    categoryId: product.categoryId,
    gender: product.gender,
    collectionName: product.collectionName ?? "",
    material: product.material ?? "",
    care: product.care ?? "",
    modelInformation: product.modelInformation ?? "",
    imageIds: product.images.map((image) => image.id),
    newImageUrls: [],
    variants: product.variants.map((variant) => ({
      id: variant.id,
      title: variant.title,
      sku: variant.sku,
      size: variant.options.size ?? "",
      color: variant.options.color ?? "",
      priceStatus: variant.priceStatus,
      amount: variant.price.amount,
      discountAmount: variant.discountAmount?.amount ?? null,
    })),
  });
}

describe("individual product edits", () => {
  it("updates copy and variant prices without changing identity or SKUs", () => {
    const values = edit();
    values.variants[0] = { ...values.variants[0], priceStatus: "known", amount: 4321, discountAmount: null, size: "XL", color: "Синий" };
    const result = applyProductEdit(product, values);
    expect(result.name).toBe("Исправленное название");
    expect(result.description).toBe("Проверенное описание");
    expect(result.id).toBe(product.id);
    expect(result.slug).toBe(product.slug);
    expect(result.variants[0].sku).toBe(product.variants[0].sku);
    expect(result.variants[0].price.amount).toBe(4321);
    expect(result.variants[0].options).toMatchObject({ size: "XL", color: "Синий" });
    expect(result.colors).toContain("Синий");
    expect(result.sizes).toContain("XL");
    expect(result.price.amount).toBe(Math.min(...result.variants
      .filter((variant) => variant.priceStatus === "known")
      .map((variant) => variant.price.amount)));
    expect(result.variants[0].discountAmount).toBeUndefined();
  });

  it("rejects missing and duplicated variants", () => {
    const values = edit();
    values.variants = values.variants.slice(1);
    expect(() => applyProductEdit(product, values)).toThrow();
    const duplicates = edit();
    duplicates.imageIds = [product.images[0].id, product.images[0].id];
    expect(() => applyProductEdit(product, duplicates)).toThrow();
  });
});
