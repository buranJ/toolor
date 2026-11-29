import { randomUUID } from "node:crypto";

import { getStore } from "@netlify/blobs";
import { z } from "zod";

import {
  getDefaultReviewRecords,
  initialsFor,
  type Review,
  type ReviewRecord,
} from "@/data/reviews";
import {
  assertCatalogWritable,
  catalogStorageEnabled,
} from "@/features/admin/catalog-store";
import type { Locale } from "@/i18n";

const reviewTextSchema = z.object({
  name: z.string().trim().max(80),
  city: z.string().trim().max(80),
  context: z.string().trim().max(80),
  quote: z.string().trim().max(600),
});

const reviewFieldsSchema = z.object({
  rating: z.number().int().min(1).max(5),
  published: z.boolean(),
  demo: z.boolean(),
  translations: z.object({
    ru: reviewTextSchema,
    en: reviewTextSchema,
    ky: reviewTextSchema,
  }),
});

function validatePublishedReview(
  value: z.infer<typeof reviewFieldsSchema>,
  context: z.RefinementCtx,
) {
  if (!value.published) return;
  for (const locale of ["ru", "en", "ky"] as const) {
    const copy = value.translations[locale];
    for (const field of ["name", "city", "context", "quote"] as const) {
      if (!copy[field]) {
        context.addIssue({
          code: "custom",
          path: ["translations", locale, field],
          message: "Заполните все поля на трёх языках перед публикацией",
        });
      }
    }
  }
}

export const reviewInputSchema = reviewFieldsSchema.superRefine(
  validatePublishedReview,
);
const reviewIdSchema = z.string().regex(/^[a-z0-9-]{1,64}$/);
const reviewRecordSchema = reviewFieldsSchema
  .extend({ id: reviewIdSchema })
  .superRefine(validatePublishedReview);
const reviewDocumentSchema = z
  .object({
    version: z.literal(1),
    reviews: z.array(reviewRecordSchema).max(30),
  })
  .superRefine((value, context) => {
    const ids = value.reviews.map((review) => review.id);
    if (new Set(ids).size !== ids.length)
      context.addIssue({
        code: "custom",
        path: ["reviews"],
        message: "Повторяющиеся ID отзывов",
      });
  });

export const reviewMutationSchema = z.object({
  expectedEtag: z.string().nullable(),
  mutation: z.discriminatedUnion("action", [
    z.object({ action: z.literal("create"), review: reviewInputSchema }),
    z.object({
      action: z.literal("update"),
      id: reviewIdSchema,
      review: reviewInputSchema,
    }),
    z.object({ action: z.literal("delete"), id: reviewIdSchema }),
    z.object({
      action: z.literal("move"),
      id: reviewIdSchema,
      direction: z.enum(["up", "down"]),
    }),
  ]),
});

export type ReviewMutation = z.infer<typeof reviewMutationSchema>["mutation"];
export type ReviewInput = z.infer<typeof reviewInputSchema>;

export class ReviewNotFoundError extends Error {}
export class ReviewLimitError extends Error {}

export function applyReviewMutation(
  reviews: ReviewRecord[],
  mutation: ReviewMutation,
) {
  const next = reviews.map((review) => ({ ...review }));
  if (mutation.action === "create") {
    if (next.length >= 30)
      throw new ReviewLimitError("Можно сохранить не более 30 отзывов");
    const created = {
      id: randomUUID(),
      ...reviewInputSchema.parse(mutation.review),
    };
    next.push(created);
    return { reviews: next, selectedId: created.id };
  }
  const index = next.findIndex((review) => review.id === mutation.id);
  if (index < 0)
    throw new ReviewNotFoundError("Отзыв не найден. Обновите страницу.");
  if (mutation.action === "update") {
    next[index] = {
      id: mutation.id,
      ...reviewInputSchema.parse(mutation.review),
    };
  } else if (mutation.action === "delete") {
    next.splice(index, 1);
  } else {
    const destination = index + (mutation.direction === "up" ? -1 : 1);
    if (destination >= 0 && destination < next.length) {
      [next[index], next[destination]] = [next[destination], next[index]];
    }
  }
  return {
    reviews: next,
    selectedId: mutation.action === "delete" ? null : mutation.id,
  };
}

function store() {
  return getStore({
    name: "toolor-catalog-production",
    consistency: "strong",
    fetch: async (input, init) => {
      const response = await fetch(input, {
        ...init,
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (
        init?.method?.toUpperCase() === "PUT" &&
        ![200, 412].includes(response.status)
      )
        throw new Error("Review storage write rejected");
      return response;
    },
  });
}

export async function getReviewState(): Promise<{
  reviews: ReviewRecord[];
  etag: string | null;
}> {
  if (!catalogStorageEnabled())
    return { reviews: getDefaultReviewRecords(), etag: null };
  try {
    const entry = await store().getWithMetadata("homepage/reviews", {
      type: "json",
      consistency: "strong",
    });
    if (!entry) return { reviews: getDefaultReviewRecords(), etag: null };
    if (!entry.etag) throw new Error("Review list has no storage version");
    const document = reviewDocumentSchema.parse(entry.data as unknown);
    return { reviews: document.reviews, etag: entry.etag };
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "MissingBlobsEnvironmentError")
      return { reviews: getDefaultReviewRecords(), etag: null };
    throw error;
  }
}

export async function saveReviewState(
  reviews: ReviewRecord[],
  etag: string | null,
) {
  assertCatalogWritable();
  const document = reviewDocumentSchema.parse({ version: 1, reviews });
  const result = await store().setJSON("homepage/reviews", document, {
    ...(etag ? { onlyIfMatch: etag } : { onlyIfNew: true }),
  });
  return result.modified;
}

export async function loadPublishedReviews(locale: Locale): Promise<Review[]> {
  const { reviews } = await getReviewState();
  return reviews
    .filter((review) => review.published)
    .map((review) => ({
      id: review.id,
      ...review.translations[locale],
      initials: initialsFor(review.translations[locale].name),
      rating: review.rating,
    }));
}
