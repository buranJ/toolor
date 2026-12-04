// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import generatedCatalog from "@/data/toolor-products.generated.json";
import type { DraftCatalog } from "@/features/admin/catalog-store";
import type { GeneratedProductFile } from "@/lib/commerce/importers/toolor-product-schema";
import { generatedProductFileSchema } from "@/lib/commerce/importers/toolor-product-schema";

const storage = vi.hoisted(() => ({
  getActiveCatalog: vi.fn<() => Promise<unknown>>(),
  getDraft: vi.fn<() => Promise<unknown>>(),
  getImage: vi.fn(async () => new Uint8Array([1])),
  replaceActiveCatalog: vi.fn<(_value: GeneratedProductFile, _version: string) => Promise<boolean>>(async () => true),
  replaceDraft: vi.fn<(_value: DraftCatalog, _etag: string) => Promise<boolean>>(async () => true),
}));
vi.mock("@/features/admin/catalog-store", () => ({
  ...storage,
  imageUrlKey: (url: string) => url,
  missingCatalogImage: "missing",
}));
vi.mock("@/features/admin/http", () => ({
  adminGate: () => null,
  privateJson: (value: unknown, status = 200) => Response.json(value, { status }),
}));

import { DELETE, GET, PUT } from "./route";

const catalog = generatedProductFileSchema.parse(generatedCatalog);
const product = catalog.products[0];
const context = { params: Promise.resolve({ id: product.id }) };

function edited() {
  return {
    name: "Название после правки",
    description: product.description,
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
  };
}

function request(scope: "draft" | "published", version: string) {
  return new NextRequest(`https://toolor.store/api/admin/catalog/products/${product.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope, version, edit: edited() }),
  });
}

function deleteRequest(scope: "draft" | "published", version: string) {
  return new NextRequest(`https://toolor.store/api/admin/catalog/products/${product.id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scope, version }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  storage.getDraft.mockResolvedValue(null);
  storage.getActiveCatalog.mockResolvedValue({
    active: { id: "active-v1" },
    catalog,
  });
});

function pendingDraft() {
  storage.getDraft.mockResolvedValue({
    etag: "draft-v1",
    draft: {
      id: "draft-id",
      catalog,
      imageUrls: [],
      prepared: {},
    },
  });
}

describe("admin per-product editor", () => {
  it("opens a product from the uploaded draft", async () => {
    pendingDraft();
    const response = await GET(
      new NextRequest(`https://toolor.store/api/admin/catalog/products/${product.id}?scope=draft`),
      context,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      scope: "draft",
      version: "draft-v1",
      product: { id: product.id, name: product.name },
    });
  });

  it("saves draft edits without publishing", async () => {
    pendingDraft();
    const response = await PUT(request("draft", "draft-v1"), context);
    expect(response.status).toBe(200);
    expect(storage.replaceDraft).toHaveBeenCalledOnce();
    const next = storage.replaceDraft.mock.calls[0][0];
    expect(next.catalog.products[0].name).toBe("Название после правки");
    expect(storage.replaceActiveCatalog).not.toHaveBeenCalled();
  });

  it("publishes only the edited product as a new active version", async () => {
    const response = await PUT(request("published", "active-v1"), context);
    expect(response.status).toBe(200);
    expect(storage.replaceActiveCatalog).toHaveBeenCalledOnce();
    const next = storage.replaceActiveCatalog.mock.calls[0][0];
    expect(next.products[0].name).toBe("Название после правки");
    expect(next.products[1]).toEqual(catalog.products[1]);
    expect(storage.replaceDraft).not.toHaveBeenCalled();
  });

  it("rejects stale editor data", async () => {
    const response = await PUT(request("published", "old-version"), context);
    expect(response.status).toBe(409);
    expect(storage.replaceActiveCatalog).not.toHaveBeenCalled();
  });

  it("prevents a published edit from being overwritten by an unfinished draft", async () => {
    pendingDraft();
    const response = await PUT(request("published", "active-v1"), context);
    expect(response.status).toBe(409);
    expect(storage.replaceActiveCatalog).not.toHaveBeenCalled();
  });

  it("rejects an SKU already assigned to another product", async () => {
    const edit = edited();
    edit.variants[0].sku = catalog.products[1].variants[0].sku;
    const response = await PUT(new NextRequest(
      `https://toolor.store/api/admin/catalog/products/${product.id}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "published", version: "active-v1", edit }),
      },
    ), context);
    expect(response.status).toBe(400);
    expect(storage.replaceActiveCatalog).not.toHaveBeenCalled();
  });

  it("removes one published product without changing the other cards", async () => {
    const response = await DELETE(deleteRequest("published", "active-v1"), context);
    expect(response.status).toBe(200);
    const next = storage.replaceActiveCatalog.mock.calls[0][0];
    expect(next.products).toHaveLength(catalog.products.length - 1);
    expect(next.products.some((item) => item.id === product.id)).toBe(false);
    expect(next.products[0]).toEqual(catalog.products[1]);
    expect(storage.replaceDraft).not.toHaveBeenCalled();
  });

  it("removes a draft product only from the draft until publication", async () => {
    pendingDraft();
    const response = await DELETE(deleteRequest("draft", "draft-v1"), context);
    expect(response.status).toBe(200);
    const next = storage.replaceDraft.mock.calls[0][0];
    expect(next.catalog.products.some((item) => item.id === product.id)).toBe(false);
    expect(storage.replaceActiveCatalog).not.toHaveBeenCalled();
  });

  it("permits removing the final product without restoring mock cards", async () => {
    storage.getActiveCatalog.mockResolvedValue({
      active: { id: "active-v1" },
      catalog: { ...catalog, products: [product] },
    });
    const response = await DELETE(deleteRequest("published", "active-v1"), context);
    expect(response.status).toBe(200);
    expect(storage.replaceActiveCatalog.mock.calls[0][0].products).toEqual([]);
  });

  it("does not delete a product when the catalog version changed", async () => {
    const response = await DELETE(deleteRequest("published", "stale"), context);
    expect(response.status).toBe(409);
    expect(storage.replaceActiveCatalog).not.toHaveBeenCalled();
  });
});
