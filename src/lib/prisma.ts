import "server-only";
import { PrismaClient } from "../../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient;
};

/**
 * node-postgres warns that `sslmode=require|prefer|verify-ca` are currently
 * treated as aliases for `verify-full` and will adopt weaker libpq semantics in
 * pg v9. Make the mode explicit as `verify-full` — identical behavior today,
 * strongest verification (cert chain + hostname), and silences the deprecation
 * warning. Neon serves certs from a public CA, so verify-full validates cleanly.
 */
function withStrictSsl(url: string | undefined): string | undefined {
  if (!url) return url;
  return url.replace(/\bsslmode=(?:require|prefer|verify-ca)\b/i, "sslmode=verify-full");
}

function createPrismaClient() {
  // DATA-08: own the pg Pool so it can be registered with Vercel's lifecycle helper.
  // min 0 + a 5 s idle timeout let idle clients close quickly; attachDatabasePool keeps the
  // function alive (waitUntil) only until they do, so a warm instance is not pinned by a
  // long-idle pool. attachDatabasePool is a no-op outside Vercel (needs VERCEL_URL + VERCEL_REGION).
  const pool = new Pool({
    connectionString: withStrictSsl(process.env.DATABASE_URL),
    max: 10,
    min: 0,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 5_000,
    maxLifetimeSeconds: 1800,
    statement_timeout: 30_000,
    idle_in_transaction_session_timeout: 60_000,
  });
  attachDatabasePool(pool);

  const adapter = new PrismaPg(pool, {
    onPoolError: (err) => {
      console.error("[Prisma Pool Error]", err.message);
    },
    onConnectionError: (err) => {
      console.error("[Prisma Connection Error]", err.message);
    },
  });
  return new PrismaClient({ adapter });
}

const prisma = globalForPrisma.prisma || createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
