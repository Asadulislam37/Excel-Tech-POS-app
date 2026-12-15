// The minimum a fresh, empty shop database needs: a default outlet and units.
// Unlike seed.ts it adds no sample products or demo IMEIs. Safe to re-run.
// Also run seed-accounts.ts for the chart of accounts.
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  // Only for a brand-new shop: never adds a second outlet to one that has its own.
  if (!(await prisma.outlet.count())) {
    await prisma.outlet.create({ data: { id: "outlet-main", name: "Main Outlet", isDefault: true } });
  }
  for (const name of ["pcs", "box", "set"]) {
    await prisma.unit.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log("Starter data ready: default outlet and 3 units.");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
