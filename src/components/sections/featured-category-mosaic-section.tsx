import Link from "next/link";

import { ResilientEditorialImage } from "@/components/media/resilient-editorial-image";
import { Container } from "@/components/ui/container";
import { ScrollRevealMark } from "@/components/ui/scroll-reveal-mark";
import { featuredCategoryMosaicItems } from "@/data/featured-category-mosaic";
import { uploadedCoverImage } from "@/data/homepage-cover-slots";
import type { CategoryMosaicImages } from "@/features/admin/catalog-store";
import { getDictionary, localePath, type Locale } from "@/i18n";
import type { Product } from "@/types";

function leadImages(product: Product | undefined, offset: number) {
  if (!product || product.images.length <= offset) return product?.images ?? [];

  return [...product.images.slice(offset), ...product.images.slice(0, offset)];
}

export function FeaturedCategoryMosaicSection({
  categoryImages,
  locale,
  products,
}: {
  categoryImages: CategoryMosaicImages;
  locale: Locale;
  products: Product[];
}) {
  const d = getDictionary(locale);
  const copy = d.home.categoryMosaic;

  const items = featuredCategoryMosaicItems.flatMap((item) => {
    const product = products.find((entry) => entry.productType === item.productType && entry.images.length)
      ?? products.find((entry) => entry.productType === item.productType);
    if (!product || (!product.images.length && !categoryImages[item.labelKey])) return [];
    return [{ ...item, label: copy.items[item.labelKey], product }];
  });
  const columns = [1, 2, 3].map((column) => ({
    column,
    items: items.filter((item) => item.column === column),
  })).filter(({ items: columnItems }) => columnItems.length);
  if (!columns.length) return null;

  return (
    <section
      className="relative overflow-hidden bg-white py-20 md:py-28"
      data-scroll-anchor="featured-categories"
      data-testid="featured-category-mosaic"
    >
      <ScrollRevealMark
        variant="grey"
        from="left"
        rotate={-7}
        targetOpacity={0.28}
        className="absolute -top-6 -left-12 z-0 w-40 md:w-56"
      />
      <Container className="relative z-10">
        <header className="text-center">
          <p className="eyebrow text-brand">{copy.kicker}</p>
          <h2 className="section-serif mt-4">{copy.title}</h2>
          <p className="text-muted mx-auto mt-4 max-w-xl text-sm leading-6">
            {copy.description}
          </p>
        </header>

        <div className={`featured-category-mosaic mt-10 md:mt-14 featured-category-mosaic-columns-${columns.length}`} data-complete={items.length === featuredCategoryMosaicItems.length}>
          {columns.map(({ column, items: columnItems }) => (
            <div
              className={`featured-category-column featured-category-column-${column}`}
              data-count={columnItems.length}
              key={column}
            >
              {columnItems.map((item, index) => (
                  <Link
                    className={`featured-category-tile featured-category-tile-${item.size} group`}
                    data-mosaic-position={(column - 1) * 2 + index + 1}
                    href={localePath(locale, item.href)}
                    key={item.href}
                  >
                    <ResilientEditorialImage
                      className="featured-category-image object-cover"
                      fallbackLabel=""
                      images={[
                        ...uploadedCoverImage(categoryImages, item.labelKey),
                        ...leadImages(item.product, item.imageOffset),
                      ]}
                      sizes="(max-width: 767px) 50vw, 33vw"
                    />
                    <span
                      aria-hidden="true"
                      className="featured-category-overlay"
                    />
                    <span className="featured-category-content">
                      <strong>{item.label}</strong>
                      <span>{copy.view}&nbsp; ↗</span>
                    </span>
                  </Link>
                ))}
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
