// Shared catalog + stock reads. ONE implementation of the stock formula so the
// storefront (`/api/shop/products`), the checkout, and the AI agent all agree.
//
// Stock rule (matches the rest of the app):
//   SERIALIZED products (phones/IMEI) → count of SerialUnit rows IN_STOCK.
//   STANDARD products (accessories)   → sum of StockLevel.quantity across outlets.
import { prisma } from "@/lib/prisma";
import { getShopProfile } from "@/lib/settings";

// Public storefront base for shareable product links (set STOREFRONT_URL to your
// domain, e.g. https://exceltech.com.bd, once it serves the shop).
// Order: STOREFRONT_URL, the shop profile's web address, then this Netlify site.
async function storefrontBase() {
  const own = process.env.STOREFRONT_URL || (await getShopProfile()).website;
  const netlify = process.env.SITE_NAME ? `https://${process.env.SITE_NAME}.netlify.app` : process.env.URL;
  return (own || netlify || "").replace(/\/$/, "");
}
export const productUrl = (base: string, slug: string) => `${base}/shop/${slug}`;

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

// ── Agent-facing reads (compact, JSON-friendly shapes for the LLM) ─────────────

export type AgentVariant = {
  variantId: string;
  sku: string;
  label: string; // "Black · 8/256" style, or "" when no color/size
  price: number; // online price if set, else retail sale price (taka, whole units)
  mrp: number | null;
  stock: number;
  inStock: boolean;
};

export type AgentProduct = {
  name: string;
  slug: string;
  url: string; // shareable storefront link
  brand: string | null;
  type: "SERIALIZED" | "STANDARD";
  description: string | null;
  variants: AgentVariant[];
};

/**
 * Search the PUBLISHED catalog for the agent. Returns compact product/variant
 * shapes with live stock and price — never raw Prisma objects (Decimals, etc.).
 */
export async function agentSearchCatalog(
  query: string,
  opts: { limit?: number } = {}
): Promise<AgentProduct[]> {
  const q = query.trim();
  const products = await prisma.product.findMany({
    where: {
      isPublished: true,
      isActive: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
              { brand: { name: { contains: q, mode: "insensitive" } } },
              { category: { name: { contains: q, mode: "insensitive" } } },
              { variants: { some: { sku: { contains: q, mode: "insensitive" } } } },
            ],
          }
        : {}),
    },
    include: {
      brand: true,
      variants: { where: { isActive: true }, include: PUBLISHED_VARIANT_INCLUDE },
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(opts.limit ?? 8, 1), 20),
  });

  const base = await storefrontBase();
  return products.map((p) => ({
    name: p.name,
    slug: p.slug,
    url: productUrl(base, p.slug),
    brand: p.brand?.name ?? null,
    type: p.type as "SERIALIZED" | "STANDARD",
    description: p.description,
    variants: p.variants.map((v) => {
      const stock = variantStock(p.type, v);
      return {
        variantId: v.id,
        sku: v.sku,
        label: [v.color?.name, v.size?.name].filter(Boolean).join(" · "),
        price: Number(v.onlinePrice ?? v.salePrice),
        mrp: v.mrp != null ? Number(v.mrp) : null,
        stock,
        inStock: stock > 0,
      };
    }),
  }));
}

/**
 * Recommend published, in-stock products within a budget (price range). Works
 * for phones and accessories. Optional `category` matches category or product
 * name (e.g. "phone", "cover", "charger"). Returns products with only the
 * variants that fit the budget, cheapest first.
 */
export async function agentProductsByBudget(opts: {
  maxPrice: number;
  minPrice?: number;
  category?: string;
  limit?: number;
}): Promise<AgentProduct[]> {
  const { maxPrice, minPrice = 0, category, limit = 8 } = opts;
  const cat = category?.trim();
  const products = await prisma.product.findMany({
    where: {
      isPublished: true,
      isActive: true,
      ...(cat
        ? {
            OR: [
              { name: { contains: cat, mode: "insensitive" } },
              { category: { name: { contains: cat, mode: "insensitive" } } },
              { brand: { name: { contains: cat, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    include: {
      brand: true,
      variants: { where: { isActive: true }, include: PUBLISHED_VARIANT_INCLUDE },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const base = await storefrontBase();
  const priceOf = (v: { onlinePrice: unknown; salePrice: unknown }) => Number(v.onlinePrice ?? v.salePrice);
  const result = products
    .map((p) => {
      const variants = p.variants
        .map((v) => {
          const stock = variantStock(p.type, v);
          return {
            variantId: v.id,
            sku: v.sku,
            label: [v.color?.name, v.size?.name].filter(Boolean).join(" · "),
            price: priceOf(v),
            mrp: v.mrp != null ? Number(v.mrp) : null,
            stock,
            inStock: stock > 0,
          };
        })
        .filter((v) => v.inStock && v.price >= minPrice && v.price <= maxPrice);
      return {
        name: p.name,
        slug: p.slug,
        url: productUrl(base, p.slug),
        brand: p.brand?.name ?? null,
        type: p.type as "SERIALIZED" | "STANDARD",
        description: p.description,
        variants,
      };
    })
    .filter((p) => p.variants.length > 0);

  const cheapest = (p: AgentProduct) => Math.min(...p.variants.map((v) => v.price));
  return result.sort((a, b) => cheapest(a) - cheapest(b)).slice(0, Math.min(Math.max(limit, 1), 20));
}

/** Look up one published variant (by id) with live stock — used before ordering. */
export async function agentGetVariant(variantId: string): Promise<
  (AgentVariant & { productName: string; slug: string }) | null
> {
  const v = await prisma.productVariant.findFirst({
    where: { id: variantId, isActive: true, product: { isPublished: true, isActive: true } },
    include: { product: true, ...PUBLISHED_VARIANT_INCLUDE },
  });
  if (!v) return null;
  const stock = variantStock(v.product.type, v);
  return {
    variantId: v.id,
    sku: v.sku,
    label: [v.color?.name, v.size?.name].filter(Boolean).join(" · "),
    price: Number(v.onlinePrice ?? v.salePrice),
    mrp: v.mrp != null ? Number(v.mrp) : null,
    stock,
    inStock: stock > 0,
    productName: v.product.name,
    slug: v.product.slug,
  };
}
