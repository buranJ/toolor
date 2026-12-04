// @vitest-environment node
import { randomUUID } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import generatedCatalog from "@/data/toolor-products.generated.json";
import { generatedProductFileSchema } from "@/lib/commerce/importers/toolor-product-schema";

const blobs = vi.hoisted(() => ({
  getWithMetadata: vi.fn<() => Promise<unknown>>(),
  setJSON: vi.fn<
    (key: string, value: unknown) => Promise<{ modified: boolean }>
  >(async () => ({ modified: true })),
}));
vi.mock("@netlify/blobs", () => ({ getStore: () => blobs }));

import { publishDraft, replaceActiveCatalog, updateCategoryMosaicImage } from "./catalog-store";

const originalDriver = process.env.CATALOG_STORAGE_DRIVER;
const originalContext = process.env.CONTEXT;

afterEach(() => {
  vi.clearAllMocks();
  if (originalDriver === undefined) delete process.env.CATALOG_STORAGE_DRIVER;
  else process.env.CATALOG_STORAGE_DRIVER = originalDriver;
  if (originalContext === undefined) delete process.env.CONTEXT;
  else process.env.CONTEXT = originalContext;
});

describe("catalog publication versions", () => {
  it("writes a fresh immutable version when the same draft is republished", async () => {
    process.env.CATALOG_STORAGE_DRIVER = "netlify";
    process.env.CONTEXT = "production";
    const draft = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      catalog: generatedProductFileSchema.parse(generatedCatalog),
      imageUrls: [],
      prepared: {},
    };
    blobs.getWithMetadata.mockResolvedValue({ data: draft, etag: "draft-v1" });

    await publishDraft(draft, "draft-v1");
    await publishDraft(draft, "draft-v1");

    const versionWrites = blobs.setJSON.mock.calls.filter(([key]) =>
      key.startsWith("catalog/versions/"),
    );
    expect(versionWrites).toHaveLength(2);
    expect(versionWrites[0][0]).not.toBe(versionWrites[1][0]);
    const activeWrites = blobs.setJSON.mock.calls.filter(
      ([key]) => key === "catalog/active",
    );
    expect(activeWrites).toHaveLength(2);
    expect(activeWrites[0][1]).toMatchObject({
      draftId: draft.id,
      draftEtag: "draft-v1",
    });
    expect(activeWrites[0][1]).not.toMatchObject({
      id: (activeWrites[1][1] as { id: string }).id,
    });
  });

  it("uses the active pointer version and preserves draft provenance when editing one product", async () => {
    process.env.CATALOG_STORAGE_DRIVER = "netlify";
    process.env.CONTEXT = "production";
    const draftId = randomUUID();
    const oldVersionId = randomUUID();
    blobs.getWithMetadata.mockResolvedValue({
      etag: "active-etag",
      data: {
        id: oldVersionId,
        publishedAt: new Date().toISOString(),
        draftId,
        draftEtag: "draft-etag",
      },
    });
    const catalog = generatedProductFileSchema.parse(generatedCatalog);

    expect(await replaceActiveCatalog(catalog, oldVersionId)).toBe(true);
    expect(blobs.setJSON).toHaveBeenCalledWith(
      "catalog/active",
      expect.objectContaining({ draftId, draftEtag: "draft-etag" }),
      { onlyIfMatch: "active-etag" },
    );
    expect(blobs.setJSON.mock.calls[0][0]).toMatch(/^catalog\/versions\//);
  });

  it("changes one homepage cover without clearing another", async () => {
    process.env.CATALOG_STORAGE_DRIVER = "netlify";
    process.env.CONTEXT = "production";
    blobs.getWithMetadata.mockResolvedValue({
      etag: "covers-v1",
      data: { hats: "a".repeat(64), splitWomen: "b".repeat(64) },
    });
    expect(await updateCategoryMosaicImage("splitMen", "c".repeat(64))).toBe(true);
    expect(blobs.setJSON).toHaveBeenCalledWith(
      "homepage/category-mosaic-images",
      {
        hats: "a".repeat(64),
        splitWomen: "b".repeat(64),
        splitMen: "c".repeat(64),
      },
      { onlyIfMatch: "covers-v1" },
    );
  });
});
