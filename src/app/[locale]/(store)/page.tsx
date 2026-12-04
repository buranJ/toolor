import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppPromoSection } from "@/components/sections/app-promo-section";
import { CategorySplitSection } from "@/components/sections/category-split-section";
import { FeaturedCollectionSection } from "@/components/sections/featured-collection-section";
import { FeaturedCategoryMosaicSection } from "@/components/sections/featured-category-mosaic-section";
import { FeaturedProductsSection } from "@/components/sections/featured-products-section";
import { HeroSection } from "@/components/sections/hero/hero-section";
import { ModernNomadsSection } from "@/components/sections/modern-nomads-section";
import { ReviewsSection } from "@/components/sections/reviews-section";
import { SustainabilitySection } from "@/components/sections/sustainability-section";
import { leadFrom, selectHomepageProducts } from "@/data/homepage-selection";
import { getCategoryMosaicImages } from "@/features/admin/catalog-store";
import { loadPublishedReviews } from "@/features/admin/reviews-store";
import { getDictionary, isLocale, localeAlternates } from "@/i18n";
import { commerce } from "@/lib/commerce";

// Read the active catalog on each request. Netlify's ISR regeneration for this
// route can time out after a catalog update; server rendering keeps the page
// current without relying on the durable regeneration path.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);

  return {
    title: d.meta.homeTitle,
    description: d.meta.homeDescription,
    alternates: {
      canonical: `/${locale}`,
      languages: localeAlternates("/"),
    },
  };
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const [{ items: products }, covers, reviews] = await Promise.all([
    commerce.getProducts({ pageSize: 2_000 }),
    getCategoryMosaicImages(),
    loadPublishedReviews(locale),
  ]);
  const { heroProduct, menProduct, womenProduct, editorialProducts, productSelection, sustainabilityProduct } = selectHomepageProducts(products);

  return (
    <div data-page="home">
      <HeroSection covers={covers} locale={locale} />
      <FeaturedCategoryMosaicSection
        categoryImages={covers}
        locale={locale}
        products={products}
      />
      <CategorySplitSection
        covers={covers}
        locale={locale}
        menProduct={menProduct}
        womenProduct={womenProduct}
      />

      <FeaturedCollectionSection covers={covers} locale={locale} products={editorialProducts} />
      <FeaturedProductsSection covers={covers} locale={locale} products={productSelection} />
      <ModernNomadsSection covers={covers} locale={locale} images={leadFrom(heroProduct, 1)} />

      <SustainabilitySection
        covers={covers}
        locale={locale}
        product={sustainabilityProduct}
      />
      <ReviewsSection locale={locale} reviews={reviews} />
      <AppPromoSection covers={covers} locale={locale} />
    </div>
  );
}
