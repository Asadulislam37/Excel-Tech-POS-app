import { NextRequest, NextResponse } from "next/server";
import { listShops } from "@/lib/platform/registry";
import { runWithShop } from "@/lib/platform/tenant";
import { sendShopReport, type ReportResult } from "@/lib/daily-report";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Secret-protected (triggered by the Netlify scheduled function, not a user).
// Public in middleware via the /api/cron prefix; the key is the real gate.
// Sends each active shop's daily report to the address that shop chose.
async function run(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key");
  if (!process.env.REPORTS_SECRET || key !== process.env.REPORTS_SECRET)
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const shops = (await listShops()).filter((s) => s.status === "ACTIVE");
  const results: { shop: string; result: ReportResult }[] = [];
  // A few shops at a time; one shop failing never stops the others.
  for (let i = 0; i < shops.length; i += 3) {
    const batch = shops.slice(i, i + 3);
    const done = await Promise.all(
      batch.map(async (s) => {
        try {
          return { shop: s.slug, result: await runWithShop(s, () => sendShopReport()) };
        } catch (e) {
          console.error("[daily report]", s.slug, e);
          return { shop: s.slug, result: { status: "failed", reason: "Shop error." } as ReportResult };
        }
      })
    );
    results.push(...done);
  }
  const count = (st: string) => results.filter((r) => r.result.status === st).length;
  return NextResponse.json({ ok: true, shops: shops.length, sent: count("sent"), skipped: count("skipped"), failed: count("failed") });
}

export async function GET(req: NextRequest) {
  return run(req);
}
export async function POST(req: NextRequest) {
  return run(req);
}
