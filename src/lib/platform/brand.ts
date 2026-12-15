// The name shown on the sign-in pages, which belong to the platform rather than to one shop.
import { getPlatformSetting } from "@/lib/platform/registry";

export type PlatformBrand = { name: string; tagline: string };

export async function getPlatformBrand(): Promise<PlatformBrand> {
  const [name, tagline] = await Promise.all([getPlatformSetting("platform_name"), getPlatformSetting("platform_tagline")]);
  return { name: name?.trim() || "Shop POS", tagline: tagline?.trim() || "Point of sale for your shop" };
}
