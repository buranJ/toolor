import {
  categoryMosaicProductImage,
  featuredCategoryMosaicItems,
} from "@/data/featured-category-mosaic";
import { leadFrom, selectHomepageProducts } from "@/data/homepage-selection";
import type { Product, ProductImage } from "@/types";

export const APP_PHONE_PHOTO_BACK =
  "https://i.postimg.cc/sXcTcBYq/color34741.jpg";
export const APP_PHONE_PHOTO_FRONT =
  "https://i.postimg.cc/8CdZ54HT/color35655.jpg";
export const HERO_POSTER_DESKTOP = "/media/hero/hero-poster.webp";
export const HERO_POSTER_MOBILE = "/media/hero/hero-poster-mobile.webp";

export const homepageCoverSlots = [
  { key: "heroDesktop", group: "hero" },
  { key: "heroMobile", group: "hero" },
  { key: "hats", group: "categories" },
  { key: "sets", group: "categories" },
  { key: "jackets", group: "categories" },
  { key: "shirts", group: "categories" },
  { key: "tshirts", group: "categories" },
  { key: "trousers", group: "categories" },
  { key: "splitMen", group: "split" },
  { key: "splitWomen", group: "split" },
  { key: "collection1", group: "collection" },
  { key: "collection2", group: "collection" },
  { key: "collection3", group: "collection" },
  { key: "collection4", group: "collection" },
  { key: "collection5", group: "collection" },
  { key: "collection6", group: "collection" },
  { key: "collection7", group: "collection" },
  { key: "featuredLead", group: "featured" },
  { key: "featuredDetail", group: "featured" },
  { key: "featuredSupport1", group: "featured" },
  { key: "featuredSupport2", group: "featured" },
  { key: "featuredSupport3", group: "featured" },
  { key: "featuredSupport4", group: "featured" },
  { key: "nomads", group: "editorial" },
  { key: "sustainability", group: "editorial" },
  { key: "appPhoneBack", group: "app" },
  { key: "appPhoneFront", group: "app" },
] as const;

export type HomepageCoverKey = (typeof homepageCoverSlots)[number]["key"];
export type HomepageCoverGroup = (typeof homepageCoverSlots)[number]["group"];
export type HomepageCovers = Partial<Record<HomepageCoverKey, string>>;

export const homepageCoverKeys = homepageCoverSlots.map((slot) => slot.key) as [
  HomepageCoverKey,
  ...HomepageCoverKey[],
];

export function uploadedCoverUrl(
  covers: HomepageCovers,
  key: HomepageCoverKey,
) {
  const id = covers[key];
  return id ? `/api/catalog-image/${id}` : null;
}

export function uploadedCoverImage(
  covers: HomepageCovers,
  key: HomepageCoverKey,
): ProductImage[] {
  const url = uploadedCoverUrl(covers, key);
  return url ? [{ id: `homepage-${key}`, url, alt: "" }] : [];
}

export function defaultHomepageCover(
  key: HomepageCoverKey,
  products: Product[],
) {
  const selection = selectHomepageProducts(products);
  const category = featuredCategoryMosaicItems.find(
    (item) => item.labelKey === key,
  );
  if (category)
    return categoryMosaicProductImage(category, products)?.url ?? null;
  if (key === "heroDesktop") return HERO_POSTER_DESKTOP;
  if (key === "heroMobile") return HERO_POSTER_MOBILE;
  if (key === "splitMen") return selection.menProduct?.images[0]?.url ?? null;
  if (key === "splitWomen")
    return selection.womenProduct?.images[0]?.url ?? null;
  if (key.startsWith("collection")) {
    const index = Number(key.slice("collection".length)) - 1;
    return selection.editorialProducts[index]?.images[0]?.url ?? null;
  }
  if (key === "featuredLead")
    return selection.productSelection[0]?.images[0]?.url ?? null;
  if (key === "featuredDetail") {
    const lead = selection.productSelection[0];
    return (
      leadFrom(lead, lead && lead.images.length > 2 ? 2 : 0)[0]?.url ?? null
    );
  }
  if (key.startsWith("featuredSupport")) {
    const index = Number(key.slice("featuredSupport".length));
    return selection.productSelection[index]?.images[0]?.url ?? null;
  }
  if (key === "nomads")
    return leadFrom(selection.heroProduct, 1)[0]?.url ?? null;
  if (key === "sustainability")
    return selection.sustainabilityProduct?.images[0]?.url ?? null;
  if (key === "appPhoneBack") return APP_PHONE_PHOTO_BACK;
  return APP_PHONE_PHOTO_FRONT;
}
