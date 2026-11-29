// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => vi.fn<() => Response | null>(() => null));
const storage = vi.hoisted(() => ({
  getReviewState: vi.fn<
    () => Promise<{ reviews: unknown[]; etag: string | null }>
  >(async () => ({ reviews: [], etag: "version-1" })),
  saveReviewState: vi.fn<
    (reviews: unknown[], etag: string | null) => Promise<boolean>
  >(async () => true),
}));

vi.mock("@/features/admin/http", () => ({
  adminGate: gate,
  privateJson: (value: unknown, status = 200) =>
    Response.json(value, { status }),
}));
vi.mock("@/features/admin/reviews-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/admin/reviews-store")>()),
  ...storage,
}));

import { GET, POST } from "./route";

function request(payload: unknown) {
  return new NextRequest("https://toolor.store/api/admin/reviews", {
    method: "POST",
    headers: {
      origin: "https://toolor.store",
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

const translated = {
  name: "Покупатель",
  city: "Бишкек",
  context: "Куртка",
  quote: "Удобная куртка.",
};
const review = {
  rating: 5,
  published: true,
  demo: false,
  translations: { ru: translated, en: translated, ky: translated },
};

afterEach(() => {
  vi.clearAllMocks();
  gate.mockReturnValue(null);
});

describe("admin reviews API", () => {
  it("blocks unauthenticated reads and writes", async () => {
    gate.mockReturnValue(
      Response.json({ error: "Forbidden" }, { status: 401 }),
    );
    expect((await GET(request({}))).status).toBe(401);
    expect((await POST(request({}))).status).toBe(401);
    expect(storage.getReviewState).not.toHaveBeenCalled();
    expect(storage.saveReviewState).not.toHaveBeenCalled();
  });

  it("rejects incomplete published reviews and stale edits", async () => {
    const incomplete = structuredClone(review);
    incomplete.translations.en.quote = "";
    const invalid = await POST(
      request({
        expectedEtag: "version-1",
        mutation: { action: "create", review: incomplete },
      }),
    );
    expect(invalid.status).toBe(400);
    expect(storage.saveReviewState).not.toHaveBeenCalled();

    const stale = await POST(
      request({
        expectedEtag: "old-version",
        mutation: { action: "create", review },
      }),
    );
    expect(stale.status).toBe(409);
    expect(storage.saveReviewState).not.toHaveBeenCalled();
  });

  it("saves a valid review and returns the selected record", async () => {
    const response = await POST(
      request({
        expectedEtag: "version-1",
        mutation: { action: "create", review },
      }),
    );
    expect(response.status).toBe(200);
    expect(storage.saveReviewState).toHaveBeenCalledOnce();
    const [saved, etag] = storage.saveReviewState.mock.calls[0];
    expect(etag).toBe("version-1");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject(review);
    expect((await response.json()).selectedId).toBeTruthy();
  });
});
