import { NextResponse } from "next/server";
import { getDeliveryCharges } from "@/lib/settings";
import { publicShop } from "@/lib/platform/public";

export const dynamic = "force-dynamic";

// Public: the storefront checkout reads the shop-wide delivery charges from here.
async function getHandler() {
  const delivery = await getDeliveryCharges();
  return NextResponse.json({ delivery });
}

export const GET = publicShop(getHandler);
