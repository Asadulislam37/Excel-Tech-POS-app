import { prisma } from "@/lib/prisma";
import { EMPTY_PROFILE, normalizeProfile, type ShopProfile } from "@/lib/shop-profile";

// ── Shop profile (name, address, logo…) ───────────────────────────────────────
export const SHOP_PROFILE_KEY = "shop_profile";

export async function getShopProfile(): Promise<ShopProfile> {
  const row = await prisma.setting.findUnique({ where: { key: SHOP_PROFILE_KEY } });
  if (!row) return EMPTY_PROFILE;
  try {
    return normalizeProfile(JSON.parse(row.value));
  } catch {
    return EMPTY_PROFILE;
  }
}

export async function saveShopProfile(input: unknown): Promise<ShopProfile> {
  const profile = normalizeProfile(input);
  const value = JSON.stringify(profile);
  await prisma.setting.upsert({
    where: { key: SHOP_PROFILE_KEY },
    create: { key: SHOP_PROFILE_KEY, value },
    update: { value },
  });
  return profile;
}

// Shop-wide delivery charge, stored in the Setting (key/value) table so the
// owner can change it in Configuration instead of typing it on every order.
export const DELIVERY_KEYS = {
  inside: "delivery_inside_dhaka",
  outside: "delivery_outside_dhaka",
} as const;

// Fallbacks used until the owner saves their own values.
export const DELIVERY_DEFAULTS = { insideDhaka: 80, outsideDhaka: 120 };

export type DeliveryCharges = { insideDhaka: number; outsideDhaka: number };

/** Read the configured Inside/Outside Dhaka delivery charges (with defaults). */
export async function getDeliveryCharges(): Promise<DeliveryCharges> {
  const rows = await prisma.setting.findMany({
    where: { key: { in: [DELIVERY_KEYS.inside, DELIVERY_KEYS.outside] } },
  });
  const map = new Map(rows.map((r) => [r.key, Number(r.value)]));
  const inside = map.get(DELIVERY_KEYS.inside);
  const outside = map.get(DELIVERY_KEYS.outside);
  return {
    insideDhaka: Number.isFinite(inside) ? (inside as number) : DELIVERY_DEFAULTS.insideDhaka,
    outsideDhaka: Number.isFinite(outside) ? (outside as number) : DELIVERY_DEFAULTS.outsideDhaka,
  };
}

/** Persist both delivery charges. */
export async function saveDeliveryCharges(charges: DeliveryCharges) {
  const entries: [string, number][] = [
    [DELIVERY_KEYS.inside, charges.insideDhaka],
    [DELIVERY_KEYS.outside, charges.outsideDhaka],
  ];
  await Promise.all(
    entries.map(([key, value]) =>
      prisma.setting.upsert({
        where: { key },
        create: { key, value: String(Math.max(0, Math.round(value) || 0)) },
        update: { value: String(Math.max(0, Math.round(value) || 0)) },
      })
    )
  );
}
