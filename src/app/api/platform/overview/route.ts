import { NextResponse } from "next/server";
import { currentStaff } from "@/lib/platform/staff";
import { getPlatformSetting, listPlatformAdmins, listShops, recentAudit } from "@/lib/platform/registry";
import { getPlatformBrand } from "@/lib/platform/brand";
import { clientFor } from "@/lib/platform/tenant";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET — everything the platform panel shows: shops (with a little activity), settings, staff, recent support log.
export async function GET() {
  const me = await currentStaff();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });

  const shops = await listShops();
  const withStats = await Promise.all(
    shops.map(async (s) => {
      try {
        const db = clientFor(s.dbName);
        const [users, sales, last] = await Promise.all([
          db.user.count({ where: { email: { not: "support@platform.invalid" } } }),
          db.sale.count(),
          db.sale.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        ]);
        return { ...s, users, sales, lastSaleAt: last?.createdAt.toISOString() ?? null };
      } catch {
        return { ...s, users: null, sales: null, lastSaleAt: null };
      }
    })
  );

  const [brand, signupOpen, staff, audit] = await Promise.all([
    getPlatformBrand(),
    getPlatformSetting("signup_open"),
    listPlatformAdmins(),
    recentAudit(60),
  ]);
  return NextResponse.json({ me, shops: withStats, settings: { ...brand, signupOpen: signupOpen === "1" }, staff, audit });
}
