// Database addresses and the "platform" database connection.
//
// One Neon project holds many databases:
//   - the platform database (the list of shops, who may sign in where, support log)
//   - one private database per shop
// All of them share the host and login in DATABASE_URL; only the database name differs.
import { Client, Pool } from "pg";

export const PLATFORM_DB = "platform";

function base(): URL {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set.");
  return new URL(raw);
}

/** Database name that DATABASE_URL points at (the first shop, for existing installs). */
export function defaultDbName(): string {
  return decodeURIComponent(base().pathname.replace(/^\//, ""));
}

/** Connection address for a named database. `direct` skips the connection pooler (needed for DDL). */
export function dbUrl(name: string, opts: { direct?: boolean } = {}): string {
  const u = base();
  u.pathname = "/" + encodeURIComponent(name);
  if (opts.direct) u.hostname = u.hostname.replace("-pooler", "");
  return u.toString();
}

// Names are interpolated into CREATE/DROP DATABASE, so they must be plain.
export const isSafeDbName = (n: string) => /^[a-z0-9_]{1,60}$/.test(n);
export function quoteDb(n: string): string {
  if (!isSafeDbName(n)) throw new Error("Unsafe database name.");
  return `"${n}"`;
}

const g = globalThis as unknown as { __platformPool?: Pool };

export function platformPool(): Pool {
  if (!g.__platformPool) {
    const pool = new Pool({ connectionString: dbUrl(PLATFORM_DB), max: 3, idleTimeoutMillis: 10_000 });
    pool.on("error", () => {}); // an idle connection dropping is not fatal; the pool reconnects
    g.__platformPool = pool;
  }
  return g.__platformPool;
}

/** Run one query on the platform database. */
export async function pq<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await platformPool().query(text, params as never[]);
  return r.rows as T[];
}

/** Run a function with a direct (non-pooled) connection to a named database. */
export async function withDirect<T>(dbName: string, fn: (c: Client) => Promise<T>): Promise<T> {
  const c = new Client({ connectionString: dbUrl(dbName, { direct: true }) });
  c.on("error", () => {});
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end().catch(() => {});
  }
}
