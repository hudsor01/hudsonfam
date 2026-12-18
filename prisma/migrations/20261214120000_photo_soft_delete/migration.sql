-- Phase 47 (DATA-06, D-06): Photo soft-delete columns (deletedAt, deletedById) and the Trash lookup index.
-- Hand-authored; applied by the owner's go in plan 47-14 with `bunx prisma migrate deploy`, never automatically.
-- Additive only and safe with the currently deployed code (it never reads or writes these columns).
-- PRE-CHECK (read-only; informational, both columns must not exist yet):
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'Photo' AND column_name IN ('deletedAt', 'deletedById');

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "deletedById" TEXT;

-- CreateIndex
CREATE INDEX "Photo_deletedAt_idx" ON "Photo"("deletedAt");
