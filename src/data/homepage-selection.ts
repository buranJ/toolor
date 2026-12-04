import type { Product } from "@/types";

/** Rotate a product's photo list without dropping its fallback image. */
export function leadFrom(product: Product | undefined, offset: number) {
  if (!product) return [];
  const images = product.images;
  if (images.length <= offset) return images;
  return [...images.slice(offset), ...images.slice(0, offset)];
}

export function selectHomepageProducts(products: Product[]) {
  const withImages = products.filter((product) => product.images.length > 0);
  const byImageWealth = [...withImages].sort(
    (a, b) => b.images.length - a.images.length,
  );

  const heroProduct =
    withImages.find((product) => product.slug === "toolor-135-1") ??
    byImageWealth.find((product) => product.gender === "men") ??
    byImageWealth[0];
  const menProduct =
    byImageWealth.find(
      (product) =>
        product.categoryId === "category-men" && product.id !== heroProduct?.id,
    ) ??
    byImageWealth.find((product) => product.categoryId === "category-men") ??
    products.find((product) => product.categoryId === "category-men");
  const womenProduct =
    byImageWealth.find((product) => product.categoryId === "category-women") ??
    products.find((product) => product.categoryId === "category-women");
  const featuredProducts = products.filter((product) => product.featured);
  const editorialProducts = [
    ...featuredProducts,
    ...byImageWealth.filter((product) => !featuredProducts.includes(product)),
  ].slice(0, 7);
  const productSelection = products
    .filter((product) => !editorialProducts.includes(product))
    .slice(0, 5);
  const sustainabilityProduct = products.find((product) =>
    Boolean(product.material),
  );

  return {
    heroProduct,
    menProduct,
    womenProduct,
    editorialProducts,
    productSelection,
    sustainabilityProduct,
  };
}
