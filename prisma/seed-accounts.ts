// Seeds the chart of accounts used by vouchers, ledgers and reports.
// Safe to re-run: accounts are upserted by code.
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

import { ACCOUNTS } from "../src/lib/platform/chart-of-accounts";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  for (const [code, name, type, isSystem] of ACCOUNTS) {
    await prisma.account.upsert({
      where: { code },
      update: { name, type, isSystem },
      create: { code, name, type, isSystem },
    });
  }
  console.log(`Chart of accounts ready: ${ACCOUNTS.length} accounts.`);
}

main().finally(() => prisma.$disconnect());
