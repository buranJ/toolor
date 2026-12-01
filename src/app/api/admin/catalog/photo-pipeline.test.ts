// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const storage = vi.hoisted(() => ({
  getDraft: vi.fn<() => Promise<unknown>>(),
  replaceDraft: vi.fn<(value: unknown, etag: string) => Promise<boolean>>(
    async () => true,
  ),
  saveImage: vi.fn(async () => "a".repeat(64)),
  publishDraft: vi.fn<(value: unknown, etag: string) => Promise<void>>(
    async () => undefined,
  ),
}));
const image = vi.hoisted(() => ({
  prepareCatalogImage: vi.fn<(url: string) => Promise<Uint8Array>>(),
}));

vi.mock("@/features/admin/catalog-store", () => ({
  ...storage,
  imageUrlKey: (url: string) => url,
  missingCatalogImage: "missing",
}));
vi.mock("@/features/admin/image-import", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/admin/image-import")>()),
  ...image,
}));
vi.mock("@/features/admin/http", () => ({
  adminGate: () => null,
  privateJson: (value: unknown, status = 200) =>
    Response.json(value, { status }),
}));

import { MissingCatalogImageError } from "@/features/admin/image-import";
import { POST as prepare } from "./prepare/route";
import { POST as publish } from "./publish/route";

function request(path: string) {
  return new NextRequest(`https://toolor.store/api/admin/catalog/${path}`, {
    method: "POST",
    headers: { origin: "https://toolor.store" },
  });
}

afterEach(() => vi.clearAllMocks());

describe("catalog photo preparation", () => {
  it("counts a missing photo and publishes the other photos", async () => {
    const missingUrl = "https://i.postimg.cc/missing.jpg";
    const goodUrl = "https://i.postimg.cc/good.jpg";
    storage.getDraft.mockResolvedValueOnce({
      etag: "v1",
      draft: { imageUrls: [missingUrl, goodUrl], prepared: {} },
    });
    image.prepareCatalogImage.mockImplementation(async (url) => {
      if (url === missingUrl) throw new MissingCatalogImageError();
      return new Uint8Array([1, 2, 3]);
    });

    const preparation = await prepare(request("prepare"));
    expect(preparation.status).toBe(200);
    expect(await preparation.json()).toMatchObject({
      done: true,
      prepared: 2,
      skipped: 1,
    });
    const prepared = storage.replaceDraft.mock.calls[0]?.[0];
    expect(prepared).toMatchObject({
      prepared: { [missingUrl]: "missing", [goodUrl]: "a".repeat(64) },
    });

    storage.getDraft.mockResolvedValueOnce({
      etag: "v2",
      draft: {
        id: "draft",
        imageUrls: [missingUrl, goodUrl],
        prepared: { [missingUrl]: "missing", [goodUrl]: "a".repeat(64) },
        catalog: {
          products: [{ images: [{ url: missingUrl }, { url: goodUrl }] }],
        },
      },
    });
    const publication = await publish(request("publish"));
    expect(publication.status).toBe(200);
    const published = storage.publishDraft.mock.calls[0]?.[0];
    expect(published).toMatchObject({
      catalog: {
        products: [
          { images: [{ url: `/api/catalog-image/${"a".repeat(64)}` }] },
        ],
      },
    });
  });

  it("commits successful photos when another source times out", async () => {
    const slowUrl = "https://i.postimg.cc/slow.jpg";
    const goodUrl = "https://i.postimg.cc/good.jpg";
    storage.getDraft.mockResolvedValueOnce({
      etag: "v1",
      draft: {
        imageUrls: [slowUrl, goodUrl],
        prepared: {},
        catalog: {
          products: [
            { name: "Куртка", images: [{ url: slowUrl }] },
            { name: "Рубашка", images: [{ url: goodUrl }] },
          ],
        },
      },
    });
    image.prepareCatalogImage.mockImplementation(async (url) => {
      if (url === slowUrl) throw new DOMException("Timed out", "TimeoutError");
      return new Uint8Array([1, 2, 3]);
    });

    const response = await prepare(request("prepare"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      done: false,
      prepared: 1,
      failed: { key: slowUrl, products: ["Куртка"] },
    });
    expect(storage.replaceDraft).toHaveBeenCalledWith(
      expect.objectContaining({ prepared: { [goodUrl]: "a".repeat(64) } }),
      "v1",
    );
  });

  it("publishes prepared photos and omits pending or missing source URLs", async () => {
    const readyUrl = "https://i.postimg.cc/ready.jpg";
    const pendingUrl = "https://i.postimg.cc/pending.jpg";
    const missingUrl = "https://i.postimg.cc/missing.jpg";
    storage.getDraft.mockResolvedValueOnce({
      etag: "v3",
      draft: {
        id: "draft-1",
        imageUrls: [readyUrl, pendingUrl, missingUrl],
        prepared: {
          [readyUrl]: "a".repeat(64),
          [missingUrl]: "missing",
        },
        catalog: {
          products: [
            { images: [{ url: readyUrl }, { url: pendingUrl }] },
            { images: [{ url: missingUrl }] },
          ],
        },
      },
    });

    const response = await publish(request("publish"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      productCount: 2,
      unpreparedPhotos: 1,
      omittedPhotos: 2,
    });
    expect(storage.publishDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        catalog: {
          products: [
            {
              images: [
                {
                  url: `/api/catalog-image/${"a".repeat(64)}`,
                  status: "reachable",
                  httpStatus: 200,
                },
              ],
            },
            { images: [] },
          ],
        },
      }),
      "v3",
    );
  });

  it("keeps a manually uploaded product photo when publishing a draft", async () => {
    const photoUrl = `/api/catalog-image/${"b".repeat(64)}`;
    storage.getDraft.mockResolvedValueOnce({
      etag: "v4",
      draft: {
        id: "draft-2",
        imageUrls: [],
        prepared: {},
        catalog: {
          products: [{ images: [{ id: "custom-photo", url: photoUrl, status: "reachable" }] }],
        },
      },
    });

    const response = await publish(request("publish"));
    expect(response.status).toBe(200);
    expect(storage.publishDraft.mock.calls[0]?.[0]).toMatchObject({
      catalog: { products: [{ images: [{ url: photoUrl }] }] },
    });
  });
});
