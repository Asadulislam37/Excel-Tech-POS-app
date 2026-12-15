// Read-only access to the product catalog of the shop's own website
// (exceltech.com.bd), used by the customer-facing agent. The website has its own
// database, separate from the POS, and publishes it through a public API.

const API = (process.env.WEBSITE_API_URL || "https://api.exceltech.com.bd/api/v1").replace(/\/$/, "");
const SITE = (process.env.WEBSITE_URL || "https://exceltech.com.bd").replace(/\/$/, "");
const TIMEOUT_MS = 8000;

/** The website's category slugs (GET /categories), offered to the model as a filter. */
export const WEBSITE_CATEGORIES = [
  "smartphones", "iphones", "android-phones", "used-mobile", "tablets", "laptops",
  "audio", "earbuds", "true-wireless-earbuds", "neckband-earphones", "wired-earphones", "headphones", "speakers",
  "wearables", "smart-watches", "fitness-bands",
  "accessories", "cases-covers", "screen-protectors", "camera-lens-protectors", "chargers", "cables",
  "power-banks", "dongles-adapters", "stylus-pens", "fans", "backpacks",
  "computing", "keyboards-mice", "gaming-accessories",
];

type Availability = "in stock" | "pre-order only" | "out of stock";

type ListItem = {
  slug: string;
  name: string;
  brand: string | null;
  price: number;
  stockState: string;
  stockQty: number;
  used?: { batteryHealth: number | null; conditionGrade: string | null } | null;
};

type Detail = {
  slug: string;
  name: string;
  brand: { name: string } | null;
  description: string | null;
  stockState: string;
  variants: {
    price: number;
    stockQuantity: number;
    attributes: Record<string, string> | null;
    used?: {
      batteryHealth: number | null;
      chargeCycles: number | null;
      conditionGrade: string | null;
      inBox: string | null;
      conditionNote: string | null;
    } | null;
    warrantyMonths: number | null;
  }[];
};

export type WebsiteProduct = {
  name: string;
  slug: string;
  url: string;
  brand: string | null;
  /** null = the website says "Call for price". */
  price: number | null;
  availability: Availability;
  unitsInStock?: number;
  condition?: string;
  batteryHealth?: number;
};

async function get<T>(path: string): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new Error("The website's product list could not be reached.");
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`The website's product list is unavailable (HTTP ${res.status}).`);
  return (await res.json()) as T;
}

const productUrl = (slug: string) => `${SITE}/product/${slug}`;

// The website lists unpriced products as 0.
const priceOrNull = (price: number) => (price > 0 ? price : null);

function availability(stockState: string): Availability {
  if (stockState === "in_stock" || stockState === "low_stock") return "in stock";
  return stockState === "pre_order" ? "pre-order only" : "out of stock";
}

function toProduct(i: ListItem): WebsiteProduct {
  const state = availability(i.stockState);
  return {
    name: i.name,
    slug: i.slug,
    url: productUrl(i.slug),
    brand: i.brand,
    price: priceOrNull(i.price),
    availability: state,
    ...(state === "in stock" ? { unitsInStock: i.stockQty } : {}),
    ...(i.used?.conditionGrade ? { condition: `Used, ${i.used.conditionGrade}` } : {}),
    ...(i.used?.batteryHealth ? { batteryHealth: i.used.batteryHealth } : {}),
  };
}

// The website's /search reports pre-order items as "out_of_stock"; the product
// itself has the right state, so ask it. On failure the search's answer stands.
async function withTrueState(item: ListItem): Promise<ListItem> {
  if (item.stockState !== "out_of_stock") return item;
  const detail = await get<Detail>(`/products/${item.slug}`).catch(() => null);
  return detail ? { ...item, stockState: detail.stockState } : item;
}

async function list(path: "/search" | "/products", params: Record<string, string | number | boolean | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const data = await get<{ items: ListItem[]; pagination: { total: number } }>(`${path}?${query}`);
  const items = await Promise.all((data?.items ?? []).map(withTrueState));
  return { totalMatches: data?.pagination.total ?? 0, products: items.map(toProduct) };
}

const validCategory = (category?: string) =>
  category && WEBSITE_CATEGORIES.includes(category) ? category : undefined;

const clampLimit = (limit?: number) => Math.min(Math.max(limit || 8, 1), 20);

/** Search the website by name, brand or model. */
export function searchWebsite(q: string, opts: { category?: string; limit?: number } = {}) {
  return list("/search", { q: q.trim(), category: validCategory(opts.category), limit: clampLimit(opts.limit) });
}

/**
 * Priced products within a budget, most expensive first. Shows what is in stock;
 * when nothing is, shows pre-order items instead (marked as such).
 */
export async function websiteProductsByBudget(opts: {
  maxPrice: number;
  minPrice?: number;
  category?: string;
  keyword?: string;
}) {
  const filters = {
    q: opts.keyword?.trim() || undefined,
    category: validCategory(opts.category),
    minPrice: Math.max(opts.minPrice || 1, 1), // 1 leaves out "call for price"
    maxPrice: opts.maxPrice,
    sort: "price_desc",
  };
  // Only /search understands a keyword.
  const path = filters.q ? "/search" : "/products";
  const inStock = await list(path, { ...filters, inStock: true, limit: 8 });
  if (inStock.products.length) return inStock;

  // /products can filter to pre-order itself; for a keyword, filter search results here.
  const rest = await list(path, filters.q ? { ...filters, limit: 20 } : { ...filters, preOrder: true, limit: 8 });
  const preOrder = rest.products.filter((p) => p.availability === "pre-order only").slice(0, 8);
  return { totalMatches: preOrder.length, products: preOrder };
}

const plainText = (html: string) =>
  html.replace(/<[^>]*>/g, "\n").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s*\n\s*/g, "\n").trim();

/** One product with its variants and condition details (null if not found). */
export async function getWebsiteProduct(slug: string) {
  if (!/^[a-z0-9-]+$/i.test(slug)) return null;
  const p = await get<Detail>(`/products/${slug}`);
  if (!p) return null;
  return {
    name: p.name,
    url: productUrl(p.slug),
    brand: p.brand?.name ?? null,
    description: plainText(p.description ?? "").slice(0, 800),
    variants: p.variants.map((v) => ({
      options: v.attributes ?? {},
      price: priceOrNull(v.price),
      availability: v.stockQuantity > 0 ? ("in stock" as const) : availability(p.stockState),
      unitsInStock: v.stockQuantity,
      warrantyMonths: v.warrantyMonths,
      ...(v.used ? { used: v.used } : {}),
    })),
  };
}
