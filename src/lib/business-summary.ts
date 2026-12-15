// Today / this-month sales snapshot, used by the daily email report.
// Plain numbers only (no Prisma Decimals).
import { prisma } from "@/lib/prisma";

// Excel Tech is in Dhaka (UTC+6, no DST). Compute day boundaries in that zone
// so "today" matches the shop's wall clock, not the server's UTC.
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** UTC Date range for a Dhaka calendar day, `daysBack` days before today. */
function dhakaDayStart(daysBack = 0): Date {
  const dhakaNow = new Date(Date.now() + DHAKA_OFFSET_MS);
  return new Date(
    Date.UTC(dhakaNow.getUTCFullYear(), dhakaNow.getUTCMonth(), dhakaNow.getUTCDate() - daysBack) -
      DHAKA_OFFSET_MS
  );
}

function dhakaMonthStart(): Date {
  const dhakaNow = new Date(Date.now() + DHAKA_OFFSET_MS);
  return new Date(Date.UTC(dhakaNow.getUTCFullYear(), dhakaNow.getUTCMonth(), 1) - DHAKA_OFFSET_MS);
}

async function salesInRange(gte: Date, lt?: Date) {
  const where = { createdAt: lt ? { gte, lt } : { gte } };
  const [agg, items] = await Promise.all([
    prisma.sale.aggregate({
      where,
      _count: true,
      _sum: { grandTotal: true, paidTotal: true, dueTotal: true },
    }),
    prisma.saleItem.findMany({
      where: { sale: where },
      select: { quantity: true, unitCost: true, lineTotal: true },
    }),
  ]);
  const revenue = Number(agg._sum.grandTotal ?? 0);
  const cogs = items.reduce((s, it) => s + Number(it.unitCost) * it.quantity, 0);
  const grossFromLines = items.reduce((s, it) => s + Number(it.lineTotal), 0);
  return {
    orders: agg._count,
    revenue,
    paid: Number(agg._sum.paidTotal ?? 0),
    due: Number(agg._sum.dueTotal ?? 0),
    // Gross profit = line revenue − cost of goods sold (excludes order-level discount/expense).
    grossProfit: Math.round(grossFromLines - cogs),
  };
}

/** Today + this-month sales snapshot. */
export async function businessSummary() {
  const [today, yesterday, month] = await Promise.all([
    salesInRange(dhakaDayStart(0), dhakaDayStart(-1)),
    salesInRange(dhakaDayStart(1), dhakaDayStart(0)),
    salesInRange(dhakaMonthStart()),
  ]);
  return { currency: "BDT", today, yesterday, thisMonth: month };
}

