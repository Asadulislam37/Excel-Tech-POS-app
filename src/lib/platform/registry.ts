// The platform registry: which shops exist, which database each one uses, which
// email address belongs to which shop, platform staff, settings and the support log.
// Stored in the "platform" database, created automatically the first time it is needed.
import { randomBytes } from "node:crypto";
import { PLATFORM_DB, defaultDbName, pq, quoteDb, withDirect } from "@/lib/platform/db";
import { slugify } from "@/lib/platform/names";
import { Client } from "pg";

export type ShopStatus = "ACTIVE" | "SUSPENDED";
export type Shop = {
  id: string;
  slug: string;
  name: string;
  dbName: string;
  status: ShopStatus;
  isDefault: boolean;
  ownerEmail: string;
  createdAt: string;
};

type ShopRow = {
  id: string; slug: string; name: string; db_name: string; status: string;
  is_default: boolean; owner_email: string; created_at: Date | string;
};

const toShop = (r: ShopRow): Shop => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  dbName: r.db_name,
  status: r.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
  isDefault: r.is_default,
  ownerEmail: r.owner_email,
  createdAt: new Date(r.created_at).toISOString(),
});

export const newId = () => randomBytes(12).toString("hex");

const SCHEMA = `
create table if not exists platform_shop (
  id          text primary key,
  slug        text not null unique,
  name        text not null,
  db_name     text not null unique,
  status      text not null default 'ACTIVE',
  is_default  boolean not null default false,
  owner_email text not null default '',
  created_at  timestamptz not null default now()
);
create unique index if not exists platform_shop_one_default on platform_shop (is_default) where is_default;
create table if not exists platform_user (
  email   text primary key,
  shop_id text not null references platform_shop(id) on delete cascade
);
create table if not exists platform_admin (
  email         text primary key,
  name          text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);
create table if not exists platform_audit (
  id      bigserial primary key,
  at      timestamptz not null default now(),
  actor   text not null,
  shop_id text,
  action  text not null,
  detail  text not null default ''
);
create table if not exists platform_setting (
  key   text primary key,
  value text not null
);
`;

// ── one-time setup ─────────────────────────────────────────────────────────────

let ready: Promise<void> | null = null;

/** Makes sure the platform database and its tables exist. Safe to call on every request. */
export function ensurePlatform(): Promise<void> {
  if (!ready) {
    ready = init().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

async function init() {
  // 1. The platform database itself (created next to the first shop's database).
  await withDirect(defaultDbName(), async (c) => {
    const have = await c.query("select 1 from pg_database where datname = $1", [PLATFORM_DB]);
    if (!have.rowCount) {
      try {
        await c.query(`CREATE DATABASE ${quoteDb(PLATFORM_DB)}`);
      } catch (e) {
        if ((e as { code?: string }).code !== "42P04") throw e; // already exists (a parallel start-up)
      }
    }
  });

  // 2. Its tables.
  await pq(SCHEMA);

  // 3. An existing single-shop install becomes the first shop.
  const [{ c }] = await pq<{ c: number }>("select count(*)::int as c from platform_shop");
  if (c === 0) await registerExistingShop();
}

/**
 * An install that already has people in the database it was using before (like Excel Tech)
 * keeps working as the first shop. A brand-new install registers nothing: the first
 * shop is created when someone signs up.
 */
async function registerExistingShop() {
  const dbName = defaultDbName();
  const found = await withDirect(dbName, async (c: Client) => {
    const has = await c.query(`select to_regclass('public."User"') as t`);
    if (!has.rows[0].t) return null;
    const users = await c.query(`select email from "User"`);
    if (!users.rowCount) return null;
    let name = "";
    try {
      const s = await c.query(`select value from "Setting" where key = 'shop_profile'`);
      if (s.rowCount) name = String(JSON.parse(s.rows[0].value).name ?? "").trim();
    } catch { /* no profile saved yet */ }
    const admin = await c.query(`select email from "User" where role = 'ADMIN' order by "createdAt" limit 1`);
    return { emails: users.rows.map((r) => String(r.email).toLowerCase()), name, owner: String(admin.rows[0]?.email ?? "") };
  });
  if (!found) return;

  const id = newId();
  const name = found.name || "My Shop";
  await pq(
    `insert into platform_shop (id, slug, name, db_name, status, is_default, owner_email)
     values ($1, $2, $3, $4, 'ACTIVE', true, $5) on conflict do nothing`,
    [id, slugify(name), name, dbName, found.owner]
  );
  const [row] = await pq<{ id: string }>("select id from platform_shop where is_default");
  if (!row) return;
  for (const email of found.emails) {
    await pq("insert into platform_user (email, shop_id) values ($1, $2) on conflict do nothing", [email, row.id]);
  }
}

// ── shops ──────────────────────────────────────────────────────────────────────

const cache = new Map<string, { at: number; shop: Shop | null }>();
const TTL_MS = 20_000;
export const clearShopCache = () => cache.clear();

async function cached(key: string, load: () => Promise<Shop | null>): Promise<Shop | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.shop;
  await ensurePlatform();
  const shop = await load();
  cache.set(key, { at: Date.now(), shop });
  return shop;
}

export const getShopById = (id: string) =>
  cached("id:" + id, async () => {
    const [r] = await pq<ShopRow>("select * from platform_shop where id = $1", [id]);
    return r ? toShop(r) : null;
  });

export const getShopBySlug = (slug: string) =>
  cached("slug:" + slug, async () => {
    const [r] = await pq<ShopRow>("select * from platform_shop where slug = $1", [slug]);
    return r ? toShop(r) : null;
  });

export const getDefaultShop = () =>
  cached("default", async () => {
    const [r] = await pq<ShopRow>("select * from platform_shop where is_default");
    return r ? toShop(r) : null;
  });

export async function listShops(): Promise<Shop[]> {
  await ensurePlatform();
  return (await pq<ShopRow>("select * from platform_shop order by created_at")).map(toShop);
}

export async function shopCount(): Promise<number> {
  await ensurePlatform();
  const [{ c }] = await pq<{ c: number }>("select count(*)::int as c from platform_shop");
  return c;
}

export async function slugTaken(slug: string): Promise<boolean> {
  await ensurePlatform();
  return (await pq("select 1 from platform_shop where slug = $1", [slug])).length > 0;
}

export async function insertShop(s: { id: string; slug: string; name: string; dbName: string; ownerEmail: string; isDefault?: boolean }) {
  await pq(
    `insert into platform_shop (id, slug, name, db_name, owner_email, is_default) values ($1,$2,$3,$4,$5,$6)`,
    [s.id, s.slug, s.name, s.dbName, s.ownerEmail, !!s.isDefault]
  );
  clearShopCache();
}

export async function setShopStatus(id: string, status: ShopStatus) {
  await pq("update platform_shop set status = $2 where id = $1", [id, status]);
  clearShopCache();
}

export async function removeShopRow(id: string) {
  await pq("delete from platform_shop where id = $1", [id]); // its email entries go with it
  clearShopCache();
}

// ── who can sign in where ──────────────────────────────────────────────────────

export async function findShopIdByEmail(email: string): Promise<string | null> {
  await ensurePlatform();
  const [r] = await pq<{ shop_id: string }>("select shop_id from platform_user where email = $1", [email.toLowerCase()]);
  return r?.shop_id ?? null;
}

/** Claims an email for a shop. False if another account already uses it. */
export async function reserveEmail(email: string, shopId: string): Promise<boolean> {
  await ensurePlatform();
  const r = await pq("insert into platform_user (email, shop_id) values ($1,$2) on conflict do nothing returning email", [email.toLowerCase(), shopId]);
  return r.length > 0;
}

export async function releaseEmail(email: string, shopId: string) {
  await ensurePlatform();
  await pq("delete from platform_user where email = $1 and shop_id = $2", [email.toLowerCase(), shopId]);
}

// ── platform staff ─────────────────────────────────────────────────────────────

export type PlatformAdmin = { email: string; name: string; passwordHash: string };

export async function getPlatformAdmin(email: string): Promise<PlatformAdmin | null> {
  await ensurePlatform();
  const [r] = await pq<{ email: string; name: string; password_hash: string }>("select * from platform_admin where email = $1", [email.toLowerCase()]);
  return r ? { email: r.email, name: r.name, passwordHash: r.password_hash } : null;
}

export async function listPlatformAdmins(): Promise<{ email: string; name: string; createdAt: string }[]> {
  await ensurePlatform();
  const rows = await pq<{ email: string; name: string; created_at: Date }>("select email, name, created_at from platform_admin order by created_at");
  return rows.map((r) => ({ email: r.email, name: r.name, createdAt: new Date(r.created_at).toISOString() }));
}

export async function platformAdminCount(): Promise<number> {
  await ensurePlatform();
  const [{ c }] = await pq<{ c: number }>("select count(*)::int as c from platform_admin");
  return c;
}

export async function savePlatformAdmin(a: PlatformAdmin) {
  await ensurePlatform();
  await pq(
    `insert into platform_admin (email, name, password_hash) values ($1,$2,$3)
     on conflict (email) do update set name = excluded.name, password_hash = excluded.password_hash`,
    [a.email.toLowerCase(), a.name, a.passwordHash]
  );
}

export async function deletePlatformAdmin(email: string) {
  await ensurePlatform();
  await pq("delete from platform_admin where email = $1", [email.toLowerCase()]);
}

// ── settings and the support log ───────────────────────────────────────────────

export async function getPlatformSetting(key: string): Promise<string | null> {
  await ensurePlatform();
  const [r] = await pq<{ value: string }>("select value from platform_setting where key = $1", [key]);
  return r?.value ?? null;
}

export async function setPlatformSetting(key: string, value: string) {
  await ensurePlatform();
  await pq("insert into platform_setting (key, value) values ($1,$2) on conflict (key) do update set value = excluded.value", [key, value]);
}

export async function audit(actor: string, shopId: string | null, action: string, detail = "") {
  await ensurePlatform();
  await pq("insert into platform_audit (actor, shop_id, action, detail) values ($1,$2,$3,$4)", [actor, shopId, action, detail]);
}

export type AuditRow = { id: number; at: string; actor: string; shopId: string | null; shopName: string | null; action: string; detail: string };

export async function recentAudit(limit = 100): Promise<AuditRow[]> {
  await ensurePlatform();
  const rows = await pq<{ id: string; at: Date; actor: string; shop_id: string | null; name: string | null; action: string; detail: string }>(
    `select a.id, a.at, a.actor, a.shop_id, s.name, a.action, a.detail
       from platform_audit a left join platform_shop s on s.id = a.shop_id
      order by a.id desc limit $1`,
    [limit]
  );
  return rows.map((r) => ({ id: Number(r.id), at: new Date(r.at).toISOString(), actor: r.actor, shopId: r.shop_id, shopName: r.name, action: r.action, detail: r.detail }));
}

