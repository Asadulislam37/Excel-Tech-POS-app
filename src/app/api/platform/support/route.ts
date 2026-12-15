import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { currentStaff } from "@/lib/platform/staff";
import { audit, getShopById } from "@/lib/platform/registry";
import { supportUserFor } from "@/lib/platform/provision";
import { SESSION_COOKIE, SUPPORT_SESSION_SECONDS, signSession } from "@/lib/session";

export const dynamic = "force-dynamic";

// POST { shopId } — open a shop to help it. Short session, clearly marked, and recorded.
export async function POST(req: NextRequest) {
  const me = await currentStaff();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const { shopId } = await req.json();
  const shop = await getShopById(String(shopId ?? ""));
  if (!shop) return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  if (shop.status !== "ACTIVE") return NextResponse.json({ error: "This shop is paused. Resume it first." }, { status: 400 });

  const user = await supportUserFor(shop);
  const token = await signSession(
    { uid: user.id, name: user.name, role: "ADMIN", email: me.email, tid: shop.id, sup: me.name || me.email },
    SUPPORT_SESSION_SECONDS
  );
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SUPPORT_SESSION_SECONDS });
  await audit(me.email, shop.id, "support_opened", `${shop.name}: support visit started`);
  return NextResponse.json({ ok: true });
}
