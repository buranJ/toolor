// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const imageKey = "a".repeat(64);
const storage = vi.hoisted(() => ({
  getDraft: vi.fn<() => Promise<unknown>>(),
  replaceDraft: vi.fn<(value: unknown, etag: string) => Promise<boolean>>(
    async () => true,
  ),
}));
const gate = vi.hoisted(() => vi.fn<() => Response | null>(() => null));

vi.mock("@/features/admin/catalog-store", () => ({
  ...storage,
  imageUrlKey: () => "a".repeat(64),
  missingCatalogImage: "missing",
}));
vi.mock("@/features/admin/http", () => ({
  adminGate: gate,
  privateJson: (value: unknown, status = 200) =>
    Response.json(value, { status }),
}));

import { POST } from "./route";

function request(key: string) {
  return new NextRequest(
    "https://toolor.store/api/admin/catalog/prepare/skip",
    {
      method: "POST",
      headers: {
        origin: "https://toolor.store",
        "content-type": "application/json",
      },
      body: JSON.stringify({ key }),
    },
  );
}

afterEach(() => {
  vi.clearAllMocks();
  gate.mockReturnValue(null);
});

describe("skip one failed catalog photo", () => {
  it("requires an authenticated admin", async () => {
    gate.mockReturnValue(
      Response.json({ error: "Forbidden" }, { status: 401 }),
    );
    expect((await POST(request(imageKey))).status).toBe(401);
    expect(storage.getDraft).not.toHaveBeenCalled();
  });

  it("rejects unknown or already prepared images", async () => {
    expect((await POST(request("invalid"))).status).toBe(400);
    storage.getDraft.mockResolvedValueOnce({
      etag: "v1",
      draft: {
        imageUrls: ["https://i.postimg.cc/photo.jpg"],
        prepared: { [imageKey]: "b".repeat(64) },
      },
    });
    expect((await POST(request(imageKey))).status).toBe(409);
    expect(storage.replaceDraft).not.toHaveBeenCalled();
  });

  it("marks only the chosen pending photo as omitted", async () => {
    const otherKey = "b".repeat(64);
    storage.getDraft.mockResolvedValueOnce({
      etag: "v1",
      draft: {
        imageUrls: ["https://i.postimg.cc/photo.jpg"],
        prepared: { [otherKey]: "c".repeat(64) },
      },
    });
    const response = await POST(request(imageKey));
    expect(response.status).toBe(200);
    expect(storage.replaceDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        prepared: { [otherKey]: "c".repeat(64), [imageKey]: "missing" },
      }),
      "v1",
    );
  });
});
