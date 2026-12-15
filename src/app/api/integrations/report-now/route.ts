import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { sendShopReport } from "@/lib/daily-report";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// POST — email the report to the saved address right now (admin only), so the owner can see it works.
export async function POST() {
  const me = await currentUser();
  if (!me || me.role !== "ADMIN") return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const r = await sendShopReport(true);
  if (r.status === "sent") return NextResponse.json({ ok: true, to: r.to });
  return NextResponse.json({ error: r.reason }, { status: 400 });
}
