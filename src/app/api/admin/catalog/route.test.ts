// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({
  getActiveCatalog: vi.fn(async () => ({
    active: {
      id: "published-version",
      draftId: "draft-1",
      draftEtag: "etag-1",
      publishedAt: "2026-11-30T00:00:00.000Z",
    },
  })),
  getDraft: vi.fn<() => Promise<unknown>>(),
  getCategoryMosaicImages: vi.fn(async () => ({})),
}));
vi.mock("@/features/admin/catalog-store", () => ({
  ...storage,
  imageUrlKey: (url: string) => url,
  missingCatalogImage: "missing",
}));
vi.mock("@/features/admin/http", () => ({
  adminGate: () => null,
  privateJson: (value: unknown, status = 200) =>
    Response.json(value, { status }),
}));
vi.mock("@/data/featured-category-mosaic", () => ({
  featuredCategoryMosaicItems: [],
  categoryMosaicProductImage: () => null,
}));
vi.mock("@/lib/commerce/catalog-data", () => ({
  loadPublishedCatalog: async () => ({
    products: [],
    collections: [],
    productOrder: [],
    collectionOrder: [],
  }),
}));

import { GET } from "./route";

function draft(prepared: Record<string, string>) {
  return {
    etag: "etag-1",
    draft: {
      id: "draft-1",
      createdAt: "2026-11-30T00:00:00.000Z",
      catalog: { source: { workbook: "assortment.xlsx" }, products: [] },
      imageUrls: ["photo-1"],
      prepared,
    },
  };
}

describe("admin catalog draft after partial publication", () => {
  it("keeps an unfinished draft visible, then hides it after full publication", async () => {
    storage.getDraft.mockResolvedValueOnce(draft({}));
    const partial = await GET(
      new NextRequest("https://toolor.store/api/admin/catalog"),
    );
    expect(partial.status).toBe(200);
    expect((await partial.json()).draft).toMatchObject({
      id: "draft-1",
      imageCount: 1,
      preparedCount: 0,
    });

    storage.getDraft.mockResolvedValueOnce(draft({ "photo-1": "image-1" }));
    const complete = await GET(
      new NextRequest("https://toolor.store/api/admin/catalog"),
    );
    expect(complete.status).toBe(200);
    expect((await complete.json()).draft).toBeNull();
  });
});
