// @vitest-environment node
import { describe, expect, it } from "vitest";

import { getDefaultReviewRecords } from "@/data/reviews";

import {
  applyReviewMutation,
  reviewInputSchema,
  reviewMutationSchema,
} from "./reviews-store";

const translation = {
  name: "Покупатель",
  city: "Бишкек",
  context: "Куртка",
  quote: "Удобная куртка.",
};
const complete = {
  rating: 4,
  published: true,
  demo: false,
  translations: { ru: translation, en: translation, ky: translation },
};

describe("admin reviews", () => {
  it("keeps the six existing reviews editable with distinct translations", () => {
    const defaults = getDefaultReviewRecords();
    expect(defaults).toHaveLength(6);
    expect(defaults.every((review) => review.published && review.demo)).toBe(
      true,
    );
    expect(
      defaults.every((review) => reviewInputSchema.safeParse(review).success),
    ).toBe(true);
    expect(defaults[0].translations.ru.quote).not.toBe(
      defaults[0].translations.en.quote,
    );
    expect(defaults[0].translations.ru).not.toHaveProperty("initials");
  });

  it("requires all three translations before publication", () => {
    const incomplete = structuredClone(complete);
    incomplete.translations.ky.quote = "";
    expect(reviewInputSchema.safeParse(incomplete).success).toBe(false);
    expect(
      reviewInputSchema.safeParse({ ...incomplete, published: false }).success,
    ).toBe(true);
    expect(reviewInputSchema.safeParse(complete).success).toBe(true);
  });

  it("creates, edits, reorders and deletes without changing other reviews", () => {
    const initial = getDefaultReviewRecords();
    const created = applyReviewMutation(initial, {
      action: "create",
      review: complete,
    });
    expect(created.reviews).toHaveLength(7);
    expect(created.selectedId).toBeTruthy();
    expect(initial).toHaveLength(6);

    const id = created.selectedId!;
    const edited = applyReviewMutation(created.reviews, {
      action: "update",
      id,
      review: { ...complete, rating: 3, published: false },
    });
    expect(edited.reviews[6].rating).toBe(3);
    expect(edited.reviews[6].published).toBe(false);

    const moved = applyReviewMutation(edited.reviews, {
      action: "move",
      id,
      direction: "up",
    });
    expect(moved.reviews[5].id).toBe(id);
    const deleted = applyReviewMutation(moved.reviews, {
      action: "delete",
      id,
    });
    expect(deleted.reviews.map((review) => review.id)).toEqual(
      initial.map((review) => review.id),
    );
  });

  it("rejects malformed mutations", () => {
    expect(
      reviewMutationSchema.safeParse({
        expectedEtag: null,
        mutation: { action: "update", id: "../orders", review: complete },
      }).success,
    ).toBe(false);
    expect(
      reviewInputSchema.safeParse({ ...complete, rating: 6 }).success,
    ).toBe(false);
  });
});
