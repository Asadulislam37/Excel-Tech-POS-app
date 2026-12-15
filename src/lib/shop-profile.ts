// The shop's own name and details, edited at Configuration → Shop Profile and
// stored in the Setting table. Safe to import from client and server code.

export type ShopProfile = {
  name: string;
  tagline: string; // short location line shown under the name
  address: string;
  phone: string;
  website: string; // online store address used in shared product links
  footerNote: string; // online store footer
  invoiceTerms: string; // one term per line
  logo: string; // small image as a data: URL, or ""
  printHeader: boolean; // false when A4 invoices go on pre-printed letterhead
};

export const EMPTY_PROFILE: ShopProfile = {
  name: "", tagline: "", address: "", phone: "", website: "",
  footerNote: "", invoiceTerms: "", logo: "", printHeader: true,
};

const MAX_LOGO_CHARS = 200_000;
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

/** Turns any input into a safe, complete profile. */
export function normalizeProfile(input: unknown): ShopProfile {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const text = (key: string, max: number) => (typeof raw[key] === "string" ? (raw[key] as string).trim().slice(0, max) : "");
  const line = (key: string, max: number) => text(key, max).replace(/\s+/g, " ");
  const website = line("website", 200).replace(/\/+$/, "");
  const logo = typeof raw.logo === "string" ? raw.logo : "";
  return {
    name: line("name", 80),
    tagline: line("tagline", 120),
    address: line("address", 250),
    phone: line("phone", 40),
    website: /^https?:\/\/[^\s"'<>]+$/i.test(website) ? website : "",
    footerNote: line("footerNote", 200),
    invoiceTerms: text("invoiceTerms", 3000),
    logo: logo.length <= MAX_LOGO_CHARS && LOGO_RE.test(logo) ? logo : "",
    printHeader: raw.printHeader !== false,
  };
}

export const shopName = (p: ShopProfile) => p.name || "My Shop";

export const termLines = (p: ShopProfile) => p.invoiceTerms.split("\n").map((t) => t.trim()).filter(Boolean);

export const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Print and export helpers are plain functions (no React), so the provider keeps
// the loaded profile here for them. Only ever set in the browser.
let current: ShopProfile = EMPTY_PROFILE;
export const currentShopProfile = () => current;
export const setCurrentShopProfile = (p: ShopProfile) => {
  current = p;
};
