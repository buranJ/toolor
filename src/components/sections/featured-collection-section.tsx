import { FeaturedCollectionSlider } from "@/components/sections/featured-collection-slider";
import type { HomepageCovers } from "@/data/homepage-cover-slots";
import { Container } from "@/components/ui/container";
import { getDictionary, type Locale } from "@/i18n";
import type { Product } from "@/types";

export function FeaturedCollectionSection({
  locale,
  products,
  covers,
}: {
  locale: Locale;
  products: Product[];
  covers: HomepageCovers;
}) {
  const d = getDictionary(locale);
  const copy = d.home.featuredCollection;
  if (!products.length) return null;

  return (
    <section
      className="featured-collection-section overflow-hidden bg-white py-20 md:py-28"
      data-scroll-anchor="collection"
    >
      <Container>
        <div className="text-center">
          <h2 className="section-serif mt-4">{copy.title}</h2>
          <p className="text-muted mx-auto mt-4 max-w-md text-sm leading-6">
            {copy.description}
          </p>
        </div>
      </Container>

      <FeaturedCollectionSlider covers={covers} locale={locale} products={products} />
    </section>
  );
}
