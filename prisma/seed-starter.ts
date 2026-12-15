// The minimum a fresh, empty shop database needs: a default outlet and units.
// Unlike seed.ts it adds no sample products or demo IMEIs. Safe to re-run.
// Also run seed-accounts.ts for the chart of accounts.
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.outlet.upsert({
    where: { id: "outlet-shyamoli" },
    update: {},
    create: {
      id: "outlet-shyamoli",
      name: "Excel Tech — Shyamoli Square",
      address: "Shyamoli Square Shopping Mall, Dhaka",
      isDefault: true,
    },
  });
  for (const name of ["pcs", "box", "set"]) {
    await prisma.unit.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log("Starter data ready: default outlet and 3 units.");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
