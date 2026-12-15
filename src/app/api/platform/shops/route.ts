import { NextRequest, NextResponse } from "next/server";
import { currentStaff } from "@/lib/platform/staff";
import { audit, getShopById, setShopStatus } from "@/lib/platform/registry";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { runWithShop } from "@/lib/platform/tenant";
import { createShop, deleteShop, EmailTakenError } from "@/lib/platform/provision";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST — create a shop for someone (the platform owner sets a first password and tells them).
export async function POST(req: NextRequest) {
  const me = await currentStaff();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const { shopName, ownerName, ownerEmail, password } = await req.json();
  const email = String(ownerEmail ?? "").trim().toLowerCase();
  if (!String(shopName ?? "").trim()) return NextResponse.json({ error: "Enter the shop name." }, { status: 400 });
  if (!String(ownerName ?? "").trim()) return NextResponse.json({ error: "Enter the owner's name." }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email for the owner." }, { status: 400 });
  if (String(password ?? "").length < 6) return NextResponse.json({ error: "The first password needs at least 6 characters." }, { status: 400 });
  try {
    const { shop } = await createShop({ shopName: String(shopName), ownerName: String(ownerName), ownerEmail: email, password: String(password) });
    await audit(me.email, shop.id, "shop_created", `${shop.name} (${shop.slug}), owner ${email}`);
    return NextResponse.json({ shop }, { status: 201 });
  } catch (e) {
    if (e instanceof EmailTakenError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[platform create shop]", e);
    return NextResponse.json({ error: "Could not create the shop. Please try again." }, { status: 500 });
  }
}

// PATCH { id, action: "suspend" | "resume" | "password", password? } — pause, reopen, or set the owner a new password.
export async function PATCH(req: NextRequest) {
  const me = await currentStaff();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const { id, action, password } = await req.json();
  const shop = await getShopById(String(id ?? ""));
  if (!shop) return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  if (action === "password") {
    if (String(password ?? "").length < 6) return NextResponse.json({ error: "The password needs at least 6 characters." }, { status: 400 });
    const hash = await hashPassword(String(password));
    const done = await runWithShop(shop, () => prisma.user.updateMany({ where: { email: shop.ownerEmail }, data: { passwordHash: hash } }));
    if (!done.count) return NextResponse.json({ error: "Could not find the owner's account." }, { status: 404 });
    await audit(me.email, shop.id, "owner_password_set", shop.name);
    return NextResponse.json({ ok: true });
  }
  if (action === "suspend") {
    if (shop.isDefault) return NextResponse.json({ error: "The original shop can't be paused here." }, { status: 400 });
    await setShopStatus(shop.id, "SUSPENDED");
    await audit(me.email, shop.id, "shop_paused", shop.name);
  } else if (action === "resume") {
    await setShopStatus(shop.id, "ACTIVE");
    await audit(me.email, shop.id, "shop_resumed", shop.name);
  } else {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}

// DELETE ?id=…&confirm=<the shop's short name> — permanently delete a PAUSED shop and all its data.
export async function DELETE(req: NextRequest) {
  const me = await currentStaff();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const confirm = req.nextUrl.searchParams.get("confirm") ?? "";
  const shop = await getShopById(id);
  if (!shop) return NextResponse.json({ error: "Shop not found." }, { status: 404 });
  if (shop.isDefault) return NextResponse.json({ error: "The original shop can't be deleted here." }, { status: 400 });
  if (shop.status !== "SUSPENDED") return NextResponse.json({ error: "Pause the shop first." }, { status: 400 });
  if (confirm !== shop.slug) return NextResponse.json({ error: "Type the shop's short name to confirm." }, { status: 400 });
  await audit(me.email, shop.id, "shop_deleted", `${shop.name} (${shop.slug}) and all its data`);
  await deleteShop(shop);
  return NextResponse.json({ ok: true });
}
