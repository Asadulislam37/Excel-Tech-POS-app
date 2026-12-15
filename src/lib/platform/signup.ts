// Who may register a new shop.
import { getPlatformSetting, shopCount } from "@/lib/platform/registry";

/** Always open for the very first shop of a new install; after that only when the platform owner opened sign-up. */
export async function signupOpen(): Promise<boolean> {
  if ((await shopCount()) === 0) return true;
  return (await getPlatformSetting("signup_open")) === "1";
}
