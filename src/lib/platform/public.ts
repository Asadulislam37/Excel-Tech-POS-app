// Routes that anyone can call (the online store, the public product list, courier webhooks)
// have no signed-in shop, so the request itself says which shop it is for.
//
// Order: ?shop=<short-name>  →  the signed-in user's shop  →  the shop the visitor last opened
// (cookie set by /store/<short-name>)  →  the original shop of this install.
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { getDefaultShop, getShopById, getShopBySlug, type Shop } from "@/lib/platform/registry";
import { runWithShop } from "@/lib/platform/tenant";

export const SHOP_COOKIE = "et_shop";

export async function shopForRequest(req: NextRequest): Promise<Shop | null> {
  const explicit = req.nextUrl.searchParams.get("shop")?.trim().toLowerCase();
  if (explicit) return getShopBySlug(explicit);

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (session?.tid) return getShopById(session.tid);

  // A visitor who opened /store/<name> keeps seeing that shop. A name that does not exist is "not found",
  // never somebody else's store.
  const visited = req.cookies.get(SHOP_COOKIE)?.value;
  if (visited) return getShopBySlug(visited.toLowerCase());
  return getDefaultShop();
}

type Handler<A extends unknown[]> = (req: NextRequest, ...rest: A) => Promise<Response>;

/** Wraps a public route so everything inside runs as the right shop (or answers 404). */
export function publicShop<A extends unknown[]>(handler: Handler<A>): Handler<A> {
  return async (req, ...rest) => {
    const shop = await shopForRequest(req);
    if (!shop) return NextResponse.json({ error: "Shop not found." }, { status: 404 });
    if (shop.status !== "ACTIVE") return NextResponse.json({ error: "This shop is not available right now." }, { status: 404 });
    return runWithShop(shop, () => handler(req, ...rest));
  };
}
