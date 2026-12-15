import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { saveShopProfile } from "@/lib/settings";

export const dynamic = "force-dynamic";

// POST — save the shop profile (admins only).
export async function POST(req: NextRequest) {
  const me = await currentUser();
  if (!me || me.role !== "ADMIN") return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body.name !== "string" || !body.name.trim())
    return NextResponse.json({ error: "Enter the shop name." }, { status: 400 });

  return NextResponse.json({ profile: await saveShopProfile(body) });
}
