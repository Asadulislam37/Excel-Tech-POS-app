import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { getShopById } from "@/lib/platform/registry";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ user: null }, { status: 401 });
  const shop = user.tid ? await getShopById(user.tid) : null;
  if (!shop || shop.status !== "ACTIVE") return NextResponse.json({ user: null, error: "This shop is paused. Please contact support." }, { status: 401 });
  // sup = set while platform staff are visiting this shop to help it.
  return NextResponse.json({ user: { name: user.name, role: user.role, email: user.email, support: user.sup ?? null } });
}
