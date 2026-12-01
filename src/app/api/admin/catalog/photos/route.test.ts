// @vitest-environment node
import sharp from "sharp";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({
  saveImage: vi.fn<(bytes: Uint8Array) => Promise<string>>(
    async () => "a".repeat(64),
  ),
}));
const gate = vi.hoisted(() => vi.fn<() => Response | null>(() => null));
vi.mock("@/features/admin/catalog-store", () => storage);
vi.mock("@/features/admin/http", () => ({
  adminGate: gate,
  privateJson: (value: unknown, status = 200) => Response.json(value, { status }),
}));

import { POST } from "./route";

function request(file: File) {
  const form = new FormData();
  form.set("file", file);
  return new NextRequest("https://toolor.store/api/admin/catalog/photos", {
    method: "POST",
    body: form,
    headers: { origin: "https://toolor.store" },
  });
}

afterEach(() => {
  vi.clearAllMocks();
  gate.mockReturnValue(null);
});

describe("admin product photos", () => {
  it("converts an uploaded photo to WebP for the catalog blob store", async () => {
    const input = await sharp({
      create: { width: 1000, height: 700, channels: 3, background: "#c6c2bd" },
    }).png().toBuffer();
    const response = await POST(request(new File([new Uint8Array(input)], "photo.png", { type: "image/png" })));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: `/api/catalog-image/${"a".repeat(64)}` });
    expect(storage.saveImage).toHaveBeenCalledOnce();
    expect((await sharp(storage.saveImage.mock.calls[0][0]).metadata()).format).toBe("webp");
  });

  it("rejects unsupported images without saving", async () => {
    const response = await POST(request(new File(["<svg/>"], "photo.svg", { type: "image/svg+xml" })));
    expect(response.status).toBe(400);
    expect(storage.saveImage).not.toHaveBeenCalled();
  });
});
