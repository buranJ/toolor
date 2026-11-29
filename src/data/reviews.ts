import { getDictionary, type Dictionary, type Locale } from "@/i18n";

export type ReviewText = {
  name: string;
  city: string;
  initials: string;
  quote: string;
  context: string;
};

export type Review = ReviewText & { id: string; rating: number };
export type ReviewContent = Omit<ReviewText, "initials">;

export type ReviewRecord = {
  id: string;
  rating: number;
  published: boolean;
  demo: boolean;
  translations: Record<Locale, ReviewContent>;
};

/**
 * Homepage testimonials. Placeholder copy for launch — replace with real
 * customer reviews (and their consent) before going live.
 *
 * Every field lives in the dictionaries, so each locale carries its own
 * transliterated name, city and quote.
 */
export const reviewKeys = [
  "azamat",
  "aruuzat",
  "daniyar",
  "nuray",
  "emir",
  "aygerim",
] as const satisfies ReadonlyArray<keyof Dictionary["reviews"]>;

export function getReviews(dictionary: Dictionary): Review[] {
  return reviewKeys.map((key) => ({
    ...dictionary.reviews[key],
    id: key,
    rating: 5,
  }));
}

export function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts.length > 1
      ? parts
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
      : (parts[0]?.slice(0, 2) ?? "")
  ).toLocaleUpperCase();
}

export function getDefaultReviewRecords(): ReviewRecord[] {
  const ru = getDictionary("ru");
  const en = getDictionary("en");
  const ky = getDictionary("ky");
  return reviewKeys.map((key) => ({
    id: key,
    rating: 5,
    published: true,
    demo: true,
    translations: {
      ru: content(ru.reviews[key]),
      en: content(en.reviews[key]),
      ky: content(ky.reviews[key]),
    },
  }));
}

function content({ name, city, context, quote }: ReviewText): ReviewContent {
  return { name, city, context, quote };
}
