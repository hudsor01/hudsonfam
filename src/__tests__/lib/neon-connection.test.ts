/**
 * Neon runtime connection verification (CLOUD-01)
 *
 * Integration test. It runs whenever DATABASE_URL is set, which includes every
 * local `bun run test` (bun auto-loads .env.local, so it reads the live
 * database), and skips in CI, where DATABASE_URL is deliberately unset.
 * Queries are read-only counts: at least 1 user, 1 collection and 1 photo.
 *
 * Does NOT re-migrate or re-seed — CLOUD-01's migrate/seed is already complete.
 */
import { describe, it, expect, afterAll } from "vitest";

const hasDb = !!process.env.DATABASE_URL;

// Live network test against Neon, which suspends compute after 5 idle minutes.
// Measured 2026-12-18: the cold wake plus three parallel pool connections takes
// about 1.8 s alone and passed 5 s under full-suite CPU load (112 workers), so
// Vitest's 5 s unit-test default is the wrong budget for this I/O.
const LIVE_DB_TIMEOUT_MS = 30_000;

describe("Neon runtime connection (CLOUD-01)", () => {
  let prismaClient: typeof import("@/lib/prisma")["default"] | undefined;

  afterAll(async () => {
    if (hasDb && prismaClient) {
      await prismaClient.$disconnect();
    }
  });

  it.skipIf(!hasDb)(
    "connects to Neon via PrismaPg pooled adapter and reads seed data",
    async () => {
      // Dynamic import so the module (and its pool) is only created when DB is available
      const { default: prisma } = await import("@/lib/prisma");
      // Assign for afterAll cleanup
      prismaClient = prisma;

      const [userCount, collectionCount, photoCount] = await Promise.all([
        prisma.user.count(),
        prisma.collection.count(),
        prisma.photo.count(),
      ]);

      expect(userCount, "at least 1 user (owner) in seed").toBeGreaterThanOrEqual(1);
      expect(collectionCount, "at least 1 collection in seed").toBeGreaterThanOrEqual(1);
      expect(photoCount, "at least 1 photo in seed").toBeGreaterThanOrEqual(1);
    },
    LIVE_DB_TIMEOUT_MS,
  );
});
