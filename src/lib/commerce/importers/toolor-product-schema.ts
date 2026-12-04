import { z } from "zod";

const moneySchema = z.object({
  amount: z.number().int().nonnegative(),
  currencyCode: z.literal("KGS"),
});

const importedImageSchema = z.object({
  id: z.string().min(1),
  // Absolute (imported) or root-relative (self-hosted /imgs/…) paths.
  url: z.string().min(1),
  alt: z.string().min(1),
  status: z
    .enum(["reachable", "unreachable", "unchecked"])
    .default("reachable"),
  httpStatus: z.number().int().nullable().default(null),
});

const importedVariantSchema = z.object({
  priceStatus: z.enum(["known", "unknown"]).default("known"),
  id: z.string().min(1),
  title: z.string().min(1),
  sku: z.string().min(1),
  availableForSale: z.literal(false),
  availabilityStatus: z.literal("unknown"),
  options: z.record(z.string(), z.string()),
  price: moneySchema,
  discountAmount: moneySchema.optional(),
});

export const importedProductSchema = z.object({
  priceStatus: z.enum(["known", "unknown"]).default("known"),
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  // Optional source copy stays empty; the presentation layer translates its fallback.
  description: z.string(),
  categoryId: z.enum([
    "category-men",
    "category-women",
    "category-accessories",
    "category-unisex",
  ]),
  productType: z.string().min(1),
  gender: z.enum(["men", "women", "unisex", "unknown"]),
  collectionIds: z.array(z.string()),
  collectionName: z.string().optional(),
  images: z.array(importedImageSchema),
  variants: z.array(importedVariantSchema).min(1),
  price: moneySchema,
  discountAmount: moneySchema.optional(),
  featured: z.boolean(),
  tags: z.array(z.string()),
  colors: z.array(z.string()),
  sizes: z.array(z.string()),
  material: z.string().optional(),
  care: z.string().optional(),
  modelInformation: z.string().optional(),
  dataSource: z.literal("spreadsheet"),
  fallbacks: z.array(
    z.enum([
      "availability-unknown",
      "price-missing",
      "description-missing",
      "gender-inferred-from-sheet-group",
      "gender-unknown",
      "images-missing",
      "size-missing",
      "color-missing",
    ]),
  ),
  source: z.object({
    workbook: z.string().min(1),
    sheet: z.string().min(1),
    rows: z.array(z.number().int().positive()).min(1),
    originalSkus: z.array(z.string().min(1)).min(1),
    productUrl: z.url().nullable(),
  }),
});

export const generatedProductFileSchema = z.object({
  source: z.object({
    workbook: z.string().min(1),
    sha256: z.string().length(64),
    generatedAt: z.iso.datetime(),
    worksheetCount: z.number().int().positive(),
    productWorksheetCount: z.number().int().positive(),
  }),
  // An owner may remove the final published product. Workbook uploads still
  // reject an empty import in the parser before reaching this schema.
  products: z.array(importedProductSchema),
});

export type ImportedProduct = z.infer<typeof importedProductSchema>;
export type GeneratedProductFile = z.infer<typeof generatedProductFileSchema>;
