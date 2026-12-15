import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, signSession, sessionMaxAge } from "@/lib/session";
import { createShop, EmailTakenError } from "@/lib/platform/provision";
import { platformAdminCount, savePlatformAdmin, shopCount } from "@/lib/platform/registry";
import { signupOpen } from "@/lib/platform/signup";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // creating a shop's database takes a few seconds

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST — a new shop signs up: it gets its own private database and its owner account.
export async function POST(req: NextRequest) {
  const { shopName, name, email, password } = await req.json();
  const cleanShop = String(shopName ?? "").trim();
  const cleanName = String(name ?? "").trim();
  const cleanEmail = String(email ?? "").trim().toLowerCase();

  if (!cleanShop) return NextResponse.json({ error: "Please enter your shop name." }, { status: 400 });
  if (cleanShop.length > 80) return NextResponse.json({ error: "The shop name is too long." }, { status: 400 });
  if (!cleanName) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!EMAIL_RE.test(cleanEmail)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (String(password ?? "").length < 6)
    return NextResponse.json({ error: "Password must be at least 6 characters." }, { status: 400 });

  if (!(await signupOpen()))
    return NextResponse.json({ error: "New shop registration is closed. Ask the platform owner for an invitation." }, { status: 403 });

  // The person who sets up a brand-new platform becomes its owner as well.
  const firstEver = (await shopCount()) === 0 && (await platformAdminCount()) === 0;

  try {
    const { shop, userId, passwordHash } = await createShop({ shopName: cleanShop, ownerName: cleanName, ownerEmail: cleanEmail, password: String(password) });
    if (firstEver) await savePlatformAdmin({ email: cleanEmail, name: cleanName, passwordHash });

    const token = await signSession({ uid: userId, name: cleanName, role: "ADMIN", email: cleanEmail, tid: shop.id });
    (await cookies()).set(SESSION_COOKIE, token, {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: sessionMaxAge,
    });
    return NextResponse.json({ id: userId, name: cleanName, role: "ADMIN", shop: shop.name });
  } catch (e) {
    if (e instanceof EmailTakenError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("[signup]", e);
    return NextResponse.json({ error: "Could not create your shop. Please try again." }, { status: 500 });
  }
}
