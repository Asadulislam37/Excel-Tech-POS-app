import { NextResponse } from "next/server";
import { corsHeaders } from "@/lib/cors";
import { getShopProfile } from "@/lib/settings";
import { publicShop } from "@/lib/platform/public";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

// GET — the shop's public details (shown on the login page, online store and chat widget).
async function getHandler() {
  return NextResponse.json({ profile: await getShopProfile() }, { headers: corsHeaders });
}

export const GET = publicShop(getHandler);
