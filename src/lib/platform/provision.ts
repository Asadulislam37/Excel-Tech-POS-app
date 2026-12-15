// Creating and removing shops.
//
// A new shop gets an empty database of its own. The tables come from the SQL generated out of
// prisma/schema.prisma (src/lib/platform/tenant-schema.ts); then the chart of accounts, a
// starting outlet and the standard units are added.
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { ACCOUNTS } from "@/lib/platform/chart-of-accounts";
import { TENANT_SCHEMA_SQL } from "@/lib/platform/tenant-schema";
import { PLATFORM_DB, isSafeDbName, quoteDb, withDirect } from "@/lib/platform/db";
import { insertShop, removeShopRow, reserveEmail, findShopIdByEmail, slugTaken, newId, type Shop } from "@/lib/platform/registry";
import { uniqueSlug } from "@/lib/platform/names";
import { clientFor, evictClient, runWithShop } from "@/lib/platform/tenant";
import { saveShopProfile } from "@/lib/settings";
import { hashPassword } from "@/lib/password";

export class EmailTakenError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "EmailTakenError";
  }
}

export const SUPPORT_EMAIL = "support@platform.invalid";

/** Fills a fresh shop database with what every shop starts with. Safe to run twice. */
export async function seedShopDefaults(db: PrismaClient) {
  await db.account.createMany({
    data: ACCOUNTS.map(([code, name, type, isSystem]) => ({ code, name, type, isSystem })),
    skipDuplicates: true,
  });
  if (!(await db.outlet.count())) await db.outlet.create({ data: { name: "Main Outlet", isDefault: true } });
  await db.unit.createMany({ data: ["pcs", "box", "set"].map((name) => ({ name })), skipDuplicates: true });
}

async function dropDb(name: string) {
  if (!isSafeDbName(name)) throw new Error("Unsafe database name.");
  await withDirect(PLATFORM_DB, (c) => c.query(`DROP DATABASE IF EXISTS ${quoteDb(name)} WITH (FORCE)`));
}

/** Creates the empty database and its tables, in one trip each. */
async function createShopDatabase(dbName: string) {
  if (!isSafeDbName(dbName)) throw new Error("Unsafe database name.");
  await withDirect(PLATFORM_DB, (c) => c.query(`CREATE DATABASE ${quoteDb(dbName)}`));
  // One multi-statement query runs as a single transaction: all tables or none.
  await withDirect(dbName, (c) => c.query(TENANT_SCHEMA_SQL));
}

export type NewShop = { shopName: string; ownerName: string; ownerEmail: string; password: string };

/** Creates a shop with its own private database and its owner (an ADMIN account). */
export async function createShop(input: NewShop): Promise<{ shop: Shop; userId: string; passwordHash: string }> {
  const email = input.ownerEmail.trim().toLowerCase();
  const name = input.shopName.trim();
  if (await findShopIdByEmail(email)) throw new EmailTakenError();

  const id = newId();
  const slug = await uniqueSlug(name, slugTaken);
  const dbName = "shop_" + randomBytes(6).toString("hex");
  const passwordHash = await hashPassword(input.password);

  let dbCreated = false;
  const cleanUp = async () => {
    evictClient(dbName);
    await removeShopRow(id).catch(() => {});
    if (dbCreated) await dropDb(dbName).catch(() => {});
  };

  try {
    dbCreated = true; // from here on a failure must remove the half-made database
    await createShopDatabase(dbName);
    await insertShop({ id, slug, name, dbName, ownerEmail: email });
    if (!(await reserveEmail(email, id))) throw new EmailTakenError();

    const shop: Shop = { id, slug, name, dbName, status: "ACTIVE", isDefault: false, ownerEmail: email, createdAt: new Date().toISOString() };
    const db = clientFor(dbName);
    await seedShopDefaults(db);
    await db.outlet.updateMany({ where: { isDefault: true }, data: { name } });
    const user = await db.user.create({ data: { name: input.ownerName.trim(), email, passwordHash, role: "ADMIN" } });
    await runWithShop(shop, () => saveShopProfile({ name }));
    return { shop, userId: user.id, passwordHash };
  } catch (e) {
    await cleanUp();
    throw e;
  }
}

/** Permanently deletes a shop and ALL of its data. Never the original shop. */
export async function deleteShop(shop: Shop) {
  if (shop.isDefault) throw new Error("The original shop can't be deleted here.");
  if (!isSafeDbName(shop.dbName) || shop.dbName === PLATFORM_DB) throw new Error("Unsafe database name.");
  evictClient(shop.dbName);
  await removeShopRow(shop.id);
  await dropDb(shop.dbName);
}

/** The shared "Support Team" account used when platform staff open a shop to help it. */
export async function supportUserFor(shop: Shop): Promise<{ id: string; name: string; email: string; role: string }> {
  const db = clientFor(shop.dbName);
  let user = await db.user.findUnique({ where: { email: SUPPORT_EMAIL } });
  if (!user) {
    user = await db.user.create({
      data: { name: "Support Team", email: SUPPORT_EMAIL, passwordHash: await hashPassword(randomBytes(24).toString("hex")), role: "ADMIN" },
    });
  } else if (!user.isActive || user.role !== "ADMIN") {
    user = await db.user.update({ where: { id: user.id }, data: { isActive: true, role: "ADMIN" } });
  }
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
