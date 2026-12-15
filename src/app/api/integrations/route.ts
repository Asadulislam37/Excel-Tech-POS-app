import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import {
  clearCourierKeys, courierState, getReportSettings, saveCourierKeys, saveReportSettings, validEmail,
} from "@/lib/integrations";
import { checkKeys } from "@/lib/steadfast";
import { mailConfigured } from "@/lib/email";
import { resolveShop } from "@/lib/platform/tenant";

export const dynamic = "force-dynamic";

async function admin() {
  const me = await currentUser();
  return me && me.role === "ADMIN" ? me : null;
}

// GET — the shop's courier and daily-report settings (admin only). Never returns the secret key.
export async function GET() {
  if (!(await admin())) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const shop = await resolveShop();
  const r = await getReportSettings();
  return NextResponse.json({
    courier: await courierState(),
    report: { enabled: r.enabled, email: r.email, source: r.source },
    mailReady: mailConfigured(),
    shopSlug: shop.slug,
    isDefault: shop.isDefault,
  });
}

// PUT { courier: { apiKey, secret } } and/or { report: { enabled, email } }
export async function PUT(req: NextRequest) {
  const me = await admin();
  if (!me) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  if (me.sup) return NextResponse.json({ error: "Support visits can't change these settings." }, { status: 403 });
  const body = await req.json().catch(() => ({}));

  if (body.courier) {
    const apiKey = String(body.courier.apiKey ?? "").trim();
    const secret = String(body.courier.secret ?? "").trim();
    if (!apiKey || !secret) return NextResponse.json({ error: "Enter both the API key and the secret key." }, { status: 400 });
    const check = await checkKeys({ apiKey, secret });
    if (!check.ok) return NextResponse.json({ error: "Steadfast did not accept these keys. Check them and try again." }, { status: 400 });
    await saveCourierKeys({ apiKey, secret });
  }
  if (body.report) {
    const enabled = body.report.enabled === true;
    const email = String(body.report.email ?? "").trim();
    if (enabled && !validEmail(email)) return NextResponse.json({ error: "Enter a valid email address for the report." }, { status: 400 });
    if (email && !validEmail(email)) return NextResponse.json({ error: "That email address does not look right." }, { status: 400 });
    await saveReportSettings({ enabled, email });
  }
  return NextResponse.json({ ok: true });
}

// DELETE — remove this shop's own courier keys.
export async function DELETE() {
  const me = await admin();
  if (!me) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  if (me.sup) return NextResponse.json({ error: "Support visits can't change these settings." }, { status: 403 });
  await clearCourierKeys();
  return NextResponse.json({ ok: true });
}
