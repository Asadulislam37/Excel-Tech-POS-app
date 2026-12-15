// `prisma` looks like one database client, but it is really a switch: every call goes to
// the database of the shop that the current request belongs to (see src/lib/platform/tenant.ts).
// That is how many shops share this one app while their data stays completely separate.
//
// Calls work exactly as before: `await prisma.sale.findMany()`, `prisma.$transaction(async (tx) => …)`
// and the array form `prisma.$transaction([prisma.a.update(…), prisma.b.create(…)])`.
import type { PrismaClient } from "@/generated/prisma/client";
import { currentClient } from "@/lib/platform/tenant";

type Dyn = Record<string, (...args: unknown[]) => unknown>;
const real = (c: PrismaClient) => c as unknown as Record<string, Dyn> & Dyn;

/** A query that has not run yet. It runs when awaited, or when handed to $transaction([...]). */
class LazyOp implements PromiseLike<unknown> {
  private started?: Promise<unknown>;
  // The shop is worked out right now, while we are still inside the request, so the query
  // still goes to the right database even if it is awaited later or from somewhere else.
  private client: Promise<PrismaClient>;
  constructor(private model: string, private method: string, private args: unknown[]) {
    this.client = currentClient();
    this.client.catch(() => {}); // the real error is raised when the query is awaited
  }

  /** The real, still-unstarted Prisma query for a given client. */
  build(client: PrismaClient): unknown {
    return real(client)[this.model][this.method](...this.args);
  }
  private run(): Promise<unknown> {
    return (this.started ??= this.client.then((c) => this.build(c)));
  }
  then<A = unknown, B = never>(
    onfulfilled?: ((value: unknown) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null
  ): Promise<A | B> {
    return this.run().then(onfulfilled, onrejected);
  }
  catch<B = never>(onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null) {
    return this.run().catch(onrejected);
  }
  finally(onfinally?: (() => void) | null) {
    return this.run().finally(onfinally);
  }
}

const modelProxy = (model: string) =>
  new Proxy({}, { get: (_t, method) => (typeof method === "symbol" ? undefined : (...args: unknown[]) => new LazyOp(model, method, args)) });

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    if (typeof prop === "symbol" || prop === "then") return undefined;

    if (prop === "$transaction") {
      return async (arg: unknown, ...rest: unknown[]) => {
        const client = await currentClient();
        // Array form: turn each pending query into a real one on this shop's client.
        if (Array.isArray(arg)) return real(client).$transaction(arg.map((q) => (q instanceof LazyOp ? q.build(client) : q)), ...rest);
        return real(client).$transaction(arg, ...rest);
      };
    }
    if (prop.startsWith("$")) {
      return async (...args: unknown[]) => real(await currentClient())[prop](...args);
    }
    return modelProxy(prop);
  },
});
