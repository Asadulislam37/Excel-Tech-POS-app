import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { SESSION_COOKIE, signSession, sessionMaxAge } from "@/lib/session";
import { findShopIdByEmail, getShopById } from "@/lib/platform/registry";
import { runWithShop } from "@/lib/platform/tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { email, password } = await req.json();
  const cleanEmail = String(email ?? "").trim().toLowerCase();

  // The email address tells us which shop this person belongs to.
  const shopId = await findShopIdByEmail(cleanEmail);
  const shop = shopId ? await getShopById(shopId) : null;
  const user = shop ? await runWithShop(shop, () => prisma.user.findUnique({ where: { email: cleanEmail } })) : null;

  // Same message whether the email is unknown or the password is wrong.
  if (!shop || !user || !(await verifyPassword(String(password ?? ""), user.passwordHash)))
    return NextResponse.json({ error: "Wrong email or password." }, { status: 401 });
  if (!user.isActive)
    return NextResponse.json({ error: "This account is disabled. Contact the admin." }, { status: 403 });
  if (shop.status !== "ACTIVE")
    return NextResponse.json({ error: "This shop is paused. Please contact support." }, { status: 403 });

  const token = await signSession({ uid: user.id, name: user.name, role: user.role, email: user.email, tid: shop.id });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: sessionMaxAge,
  });

  return NextResponse.json({ id: user.id, name: user.name, role: user.role });
}
