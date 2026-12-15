import { NextRequest, NextResponse } from "next/server";
import { currentStaff } from "@/lib/platform/staff";
import { audit, deletePlatformAdmin, getPlatformAdmin, platformAdminCount, savePlatformAdmin } from "@/lib/platform/registry";
import { hashPassword } from "@/lib/password";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST { email, name, password } — add a support/staff account for the platform panel.
export async function POST(req: NextRequest) {
  const me = await currentStaff();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const { email, name, password } = await req.json();
  const clean = String(email ?? "").trim().toLowerCase();
  if (!EMAIL_RE.test(clean)) return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
  if (!String(name ?? "").trim()) return NextResponse.json({ error: "Enter a name." }, { status: 400 });
  if (String(password ?? "").length < 8) return NextResponse.json({ error: "Staff passwords need at least 8 characters." }, { status: 400 });
  if (await getPlatformAdmin(clean)) return NextResponse.json({ error: "That email is already platform staff." }, { status: 400 });
  await savePlatformAdmin({ email: clean, name: String(name).trim(), passwordHash: await hashPassword(String(password)) });
  await audit(me.email, null, "staff_added", clean);
  return NextResponse.json({ ok: true }, { status: 201 });
}

// DELETE ?email=… — remove a staff account (never yourself, never the last one).
export async function DELETE(req: NextRequest) {
  const me = await currentStaff();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const email = (req.nextUrl.searchParams.get("email") ?? "").toLowerCase();
  if (email === me.email.toLowerCase()) return NextResponse.json({ error: "You can't remove yourself." }, { status: 400 });
  if ((await platformAdminCount()) <= 1) return NextResponse.json({ error: "There must be at least one platform owner." }, { status: 400 });
  await deletePlatformAdmin(email);
  await audit(me.email, null, "staff_removed", email);
  return NextResponse.json({ ok: true });
}
