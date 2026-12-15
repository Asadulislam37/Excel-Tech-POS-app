// Shop names and web-safe short names ("slugs").

// Slugs that would clash with the app's own pages.
const RESERVED = new Set([
  "platform", "api", "shop", "store", "login", "signup", "admin", "www", "app", "static", "assets",
  "forgot-password", "reset-password", "config", "inventory", "sales", "accounting", "support",
]);

export function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return s || "shop";
}

/** A slug nobody else uses: tries the plain one, then adds -2, -3 … */
export async function uniqueSlug(name: string, taken: (slug: string) => Promise<boolean>): Promise<string> {
  const root = slugify(name);
  for (let i = 1; i < 500; i++) {
    const candidate = i === 1 ? root : `${root}-${i}`;
    if (RESERVED.has(candidate)) continue;
    if (!(await taken(candidate))) return candidate;
  }
  return `${root}-${Math.random().toString(36).slice(2, 8)}`;
}

export const isValidSlug = (s: string) => /^[a-z0-9][a-z0-9-]{0,39}$/.test(s) && !RESERVED.has(s);
