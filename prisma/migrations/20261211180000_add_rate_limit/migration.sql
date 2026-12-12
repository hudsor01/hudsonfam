-- Phase 44 (AUTHZ-08): Better Auth database rate-limit table.
-- Hand-authored; applied by the owner (plan 44-03) with `npx prisma migrate deploy`, never automatically.
-- Additive and unused by the currently deployed code; must be applied BEFORE any build with rateLimit.storage = "database" runs (previews share this database).

-- CreateTable
CREATE TABLE "rateLimit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "lastRequest" BIGINT NOT NULL,

    CONSTRAINT "rateLimit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rateLimit_key_key" ON "rateLimit"("key");
