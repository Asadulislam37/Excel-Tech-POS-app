// Shared catalog + stock reads. ONE implementation of the stock formula so the
// storefront (`/api/shop/products`) and the checkout agree.
//
// Stock rule (matches the rest of the app):
//   SERIALIZED products (phones/IMEI) → count of SerialUnit rows IN_STOCK.
//   STANDARD products (accessories)   → sum of StockLevel.quantity across outlets.
import { prisma } from "@/lib/prisma";

// Include used everywhere we need to compute a published variant's stock.
export const PUBLISHED_VARIANT_INCLUDE = {
  color: true,
  size: true,
  stockLevels: true,
  _count: { select: { serialUnits: { where: { status: "IN_STOCK" as const } } } },
} as const;

type StockableVariant = {
  stockLevels: { quantity: number }[];
  _count: { serialUnits: number };
};

/** On-hand quantity for a single variant, given its product's tracking type. */
export function variantStock(productType: string, v: StockableVariant): number {
  return productType === "SERIALIZED"
    ? v._count.serialUnits
    : v.stockLevels.reduce((s, x) => s + x.quantity, 0);
}

// ── Storefront reads (back the /api/shop/products route) ──────────────────────

/** Full published catalog list + the brands that have published products. */
export async function listPublishedProducts(opts: { q?: string; brand?: string } = {}) {
  const q = opts.q?.trim() ?? "";
  const brand = opts.brand?.trim() ?? "";
  const [products, brands] = await Promise.all([
    prisma.product.findMany({
      where: {
        isPublished: true,
        isActive: true,
        ...(brand ? { brand: { name: brand } } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" as const } },
                { brand: { name: { contains: q, mode: "insensitive" as const } } },
              ],
            }
          : {}),
      },
      include: {
        brand: true,
        variants: { where: { isActive: true }, include: PUBLISHED_VARIANT_INCLUDE },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    prisma.brand.findMany({
      where: { products: { some: { isPublished: true, isActive: true } } },
      orderBy: { name: "asc" },
    }),
  ]);
  return { products, brands };
}

/** A single published product by storefront slug (null if not found/unpublished). */
export function getPublishedProduct(slug: string) {
  return prisma.product.findFirst({
    where: { slug, isPublished: true, isActive: true },
    include: {
      brand: true,
      category: true,
      warrantyPolicy: true,
      variants: { where: { isActive: true }, include: PUBLISHED_VARIANT_INCLUDE },
    },
  });
}

// ── Public API reads (for the exceltech.com.bd website to consume) ────────────
// Clean, stable JSON shapes so the external site can render products and show
// live stock straight from the POS (the single source of truth).

export type PublicVariant = {
  id: string;
  sku: string;
  barcode: string | null;
  color: string | null;
  size: string | null;
  price: number; // online price if set, else retail
  mrp: number | null;
  stock: number;
  inStock: boolean;
};
export type PublicProduct = {
  id: string;
  name: string;
  slug: string;
  type: "SERIALIZED" | "STANDARD";
  brand: string | null;
  category: string | null;
  warranty: string | null;
  description: string | null;
  imageUrl: string | null;
  variants: PublicVariant[];
};

function toPublicVariant(productType: string, v: {
  id: string; sku: string; barcode: string | null;
  color: { name: string } | null; size: { name: string } | null;
  onlinePrice: unknown; salePrice: unknown; mrp: unknown;
  stockLevels: { quantity: number }[]; _count: { serialUnits: number };
}): PublicVariant {
  const stock = variantStock(productType, v);
  return {
    id: v.id,
    sku: v.sku,
    barcode: v.barcode,
    color: v.color?.name ?? null,
    size: v.size?.name ?? null,
    price: Number(v.onlinePrice ?? v.salePrice),
    mrp: v.mrp != null ? Number(v.mrp) : null,
    stock,
    inStock: stock > 0,
  };
}

/** Full published catalog for the website. Optional slug returns one product. */
export async function listPublicCatalog(slug?: string): Promise<PublicProduct[]> {
  const products = await prisma.product.findMany({
    where: { isPublished: true, isActive: true, ...(slug ? { slug } : {}) },
    include: {
      brand: true,
      category: true,
      warrantyPolicy: true,
      variants: { where: { isActive: true }, include: PUBLISHED_VARIANT_INCLUDE },
    },
    orderBy: { createdAt: "desc" },
  });
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    type: p.type as "SERIALIZED" | "STANDARD",
    brand: p.brand?.name ?? null,
    category: p.category?.name ?? null,
    warranty: p.warrantyPolicy?.name ?? null,
    description: p.description,
    imageUrl: p.imageUrl,
    variants: p.variants.map((v) => toPublicVariant(p.type, v)),
  }));
}

/** Live stock keyed by SKU. Pass `skus` to limit; omit for all published. */
export async function publicStockBySku(skus?: string[]): Promise<Record<string, number>> {
  const variants = await prisma.productVariant.findMany({
    where: {
      isActive: true,
      product: { isPublished: true, isActive: true },
      ...(skus && skus.length ? { sku: { in: skus } } : {}),
    },
    include: {
      product: { select: { type: true } },
      stockLevels: true,
      _count: { select: { serialUnits: { where: { status: "IN_STOCK" } } } },
    },
  });
  const map: Record<string, number> = {};
  for (const v of variants) map[v.sku] = variantStock(v.product.type, v);
  return map;
}

