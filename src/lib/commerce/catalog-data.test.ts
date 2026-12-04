// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import generatedCatalog from "@/data/toolor-products.generated.json";
import { generatedProductFileSchema } from "@/lib/commerce/importers/toolor-product-schema";
import { mockProducts } from "./mock/data";

const storage = vi.hoisted(() => ({
  getActiveCatalog: vi.fn<() => Promise<unknown>>(async () => null),
  getPriorities: vi.fn(async () => ({ productIds: [] as string[], collectionIds: [] as string[] })),
}));
vi.mock("@/features/admin/catalog-store", () => ({
  ...storage,
}));

import { loadPublishedCatalog } from "./catalog-data";
import { MockCommerceProvider } from "./mock/provider";

describe("published catalog priority", () => {
  beforeEach(() => {
    storage.getActiveCatalog.mockResolvedValue(null);
    storage.getPriorities.mockResolvedValue({
      productIds: [...mockProducts.map((product) => product.id)].reverse(),
      collectionIds: [],
    });
  });

  it("moves owner-ranked products to the front and promotes the first six", async () => {
    const provider = new MockCommerceProvider(loadPublishedCatalog);
    const result = await provider.getProducts({ pageSize: 10 });
    expect(result.items[0]?.id).toBe(mockProducts.at(-1)?.id);
    expect(result.items.slice(0, 6).every((product) => product.featured)).toBe(true);
    expect(result.items[6]?.featured).toBe(false);
  });

  it("removes a deleted product from priority order while keeping surviving order", async () => {
    const catalog = generatedProductFileSchema.parse(generatedCatalog);
    const deleted = catalog.products[0];
    storage.getActiveCatalog.mockResolvedValue({
      active: { id: "v2" },
      catalog: { ...catalog, products: catalog.products.slice(1) },
    });
    storage.getPriorities.mockResolvedValue({
      productIds: [catalog.products[2].id, deleted.id, catalog.products[1].id],
      collectionIds: [],
    });
    const current = await loadPublishedCatalog();
    expect(current.productOrder.slice(0, 2)).toEqual([
      catalog.products[2].id,
      catalog.products[1].id,
    ]);
    expect(current.products.some((product) => product.id === deleted.id)).toBe(false);
  });

  it("does not restore bundled products after the final card is deleted", async () => {
    const catalog = generatedProductFileSchema.parse(generatedCatalog);
    storage.getActiveCatalog.mockResolvedValue({
      active: { id: "empty" },
      catalog: { ...catalog, products: [] },
    });
    const current = await loadPublishedCatalog();
    expect(current.products).toEqual([]);
    const result = await new MockCommerceProvider(loadPublishedCatalog).getProducts();
    expect(result.totalItems).toBe(0);
  });
});
