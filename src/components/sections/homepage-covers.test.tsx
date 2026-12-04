import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/ui/scroll-reveal-mark", () => ({
  ScrollRevealMark: () => null,
}));
vi.mock("@/components/ui/rune-reveal", () => ({ RuneReveal: () => null }));

import { selectHomepageProducts } from "@/data/homepage-selection";
import { featuredCategoryMosaicItems } from "@/data/featured-category-mosaic";
import { mockProducts } from "@/lib/commerce/mock";

import { AppPromoSection } from "./app-promo-section";
import { CategorySplitSection } from "./category-split-section";
import { FeaturedCategoryMosaicSection } from "./featured-category-mosaic-section";
import { FeaturedProductsSection } from "./featured-products-section";

const coverId = "a".repeat(64);
const coverPath = `/api/catalog-image/${coverId}`;

function hasCover(image: Element | null) {
  return decodeURIComponent(image?.getAttribute("src") ?? "").includes(
    coverPath,
  );
}

describe("homepage cover slots", () => {
  it("changes only the selected category tile", () => {
    render(
      <FeaturedCategoryMosaicSection
        categoryImages={{ hats: coverId }}
        locale="ru"
        products={mockProducts}
      />,
    );
    const section = screen.getByTestId("featured-category-mosaic");
    const hats = within(section).getByRole("link", { name: /Головные уборы/ });
    const jackets = within(section).getByRole("link", { name: /Куртки/ });
    expect(hasCover(hats.querySelector("img"))).toBe(true);
    expect(hasCover(jackets.querySelector("img"))).toBe(false);
  });

  it("removes an empty category tile and its link after its products are deleted", () => {
    const removedType = featuredCategoryMosaicItems[0].productType;
    const remaining = mockProducts.filter(
      (product) => product.productType !== removedType,
    );
    render(
      <FeaturedCategoryMosaicSection
        categoryImages={{}}
        locale="ru"
        products={remaining}
      />,
    );
    expect(
      screen.queryByRole("link", { name: /Головные уборы/ }),
    ).not.toBeInTheDocument();
    expect(
      screen
        .getByTestId("featured-category-mosaic")
        .querySelector(".featured-category-mosaic"),
    ).toHaveAttribute("data-complete", "false");
  });

  it("uses distinct covers for the two large category panels", () => {
    const selection = selectHomepageProducts(mockProducts);
    render(
      <CategorySplitSection
        covers={{ splitMen: coverId }}
        locale="ru"
        menProduct={selection.menProduct}
        womenProduct={selection.womenProduct}
      />,
    );
    const men = screen.getByRole("link", { name: /Мужчинам/ });
    const women = screen.getByRole("link", { name: /Женщинам/ });
    expect(hasCover(men.querySelector("img"))).toBe(true);
    expect(hasCover(women.querySelector("img"))).toBe(false);
  });

  it("uses the chosen cover on a featured product card", () => {
    const products = selectHomepageProducts(mockProducts).productSelection;
    render(
      <FeaturedProductsSection
        covers={{ featuredLead: coverId }}
        locale="ru"
        products={products}
      />,
    );
    const lead = screen.getAllByTestId("product-card")[0];
    expect(hasCover(lead.querySelector("img"))).toBe(true);
  });

  it("replaces one phone mockup image without changing app links", () => {
    const { container } = render(
      <AppPromoSection covers={{ appPhoneFront: coverId }} locale="ru" />,
    );
    const phones = container.querySelectorAll(".app-phone-photo img");
    expect(phones).toHaveLength(2);
    expect(hasCover(phones[0])).toBe(false);
    expect(hasCover(phones[1])).toBe(true);
    expect(screen.getAllByRole("link", { name: /Google Play/ })).toHaveLength(
      2,
    );
  });
});
