-- Phase 41 (D-08): album ownership.
-- "createdById" records the user id of the member/admin/owner who created an album.
-- Nullable: surface collections (memorial, featured) and any album with no resolvable
-- owner stay NULL, which the app treats as owner-created (members cannot mutate them).
-- Backfill: every existing album is assigned to the earliest-created owner account.
-- Hand-authored; applied by the owner (plan 41-08), never automatically.

-- AlterTable
ALTER TABLE "Collection" ADD COLUMN "createdById" TEXT;

-- Backfill existing albums to the owner
UPDATE "Collection"
SET "createdById" = (SELECT "id" FROM "user" WHERE "role" = 'owner' ORDER BY "createdAt" ASC LIMIT 1)
WHERE "kind" = 'album' AND "createdById" IS NULL;

-- CreateIndex
CREATE INDEX "Collection_createdById_idx" ON "Collection"("createdById");
