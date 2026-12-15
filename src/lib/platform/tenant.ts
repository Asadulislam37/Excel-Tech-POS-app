// Which shop is this request for, and the database client for that shop.
//
// Rules (fail closed: with no shop the request gets an error, never someone else's data):
//   1. Code that runs outside a signed-in request (public store, webhooks, sign-in, support
//      tools) wraps its work in runWithShop(shop, …).
//   2. Otherwise the shop is the one named inside the signed session cookie.
import { AsyncLocalStorage } from "node:async_hooks";
import { cookies } from "next/headers";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import { getShopById, type Shop } from "@/lib/platform/registry";
import { dbUrl } from "@/lib/platform/db";

export class NoShopError extends Error {
  constructor(message = "No shop is selected for this request.") {
    super(message);
    this.name = "NoShopError";
  }
}
export class ShopPausedError extends Error {
  constructor() {
    super("This shop is paused. Please contact support.");
    this.name = "ShopPausedError";
  }
}

const als = new AsyncLocalStorage<Shop>();

/** Run `fn` as the given shop. Every database call inside uses that shop's database. */
export function runWithShop<T>(shop: Shop, fn: () => Promise<T>): Promise<T> {
  return als.run(shop, fn);
}

// A few shops' clients stay warm in memory; the least recently used is dropped.
const MAX_CLIENTS = 8;
const g = globalThis as unknown as { __shopClients?: Map<string, PrismaClient> };

/** The Prisma client for one shop database (pooled connection). */
export function clientFor(dbName: string): PrismaClient {
  const clients = (g.__shopClients ??= new Map());
  const hit = clients.get(dbName);
  if (hit) {
    clients.delete(dbName); // re-insert to mark as recently used
    clients.set(dbName, hit);
    return hit;
  }
  const client = new PrismaClient({ adapter: new PrismaNeon({ connectionString: dbUrl(dbName) }) });
  clients.set(dbName, client);
  while (clients.size > MAX_CLIENTS) {
    const oldest = clients.keys().next().value as string;
    const old = clients.get(oldest);
    clients.delete(oldest);
    void old?.$disconnect().catch(() => {});
  }
  return client;
}

/** Forget a shop's cached client (after the shop is deleted). */
export function evictClient(dbName: string) {
  const clients = g.__shopClients;
  const c = clients?.get(dbName);
  clients?.delete(dbName);
  void c?.$disconnect().catch(() => {});
}

/** The shop for the current request. Throws NoShopError / ShopPausedError. */
export async function resolveShop(): Promise<Shop> {
  const inContext = als.getStore();
  if (inContext) return inContext;

  let token: string | undefined;
  try {
    token = (await cookies()).get(SESSION_COOKIE)?.value;
  } catch {
    throw new NoShopError(); // not inside a request (for example, while building)
  }
  const session = await verifySession(token);
  if (!session?.tid) throw new NoShopError();
  const shop = await getShopById(session.tid);
  if (!shop) throw new NoShopError("This shop no longer exists.");
  if (shop.status !== "ACTIVE") throw new ShopPausedError();
  return shop;
}

export async function currentClient(): Promise<PrismaClient> {
  return clientFor((await resolveShop()).dbName);
}
