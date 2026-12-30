-- Phase 53 (SHARE, REVIEW, MEM-02): photos and memories sent in from /share, held for the owner.
-- Additive only: the live site keeps working before and after it runs.
-- Apply it BEFORE merging the code that reads these tables, on the owner's go, with `bunx prisma migrate deploy`.
-- PRE-CHECK (read-only; no rows expected):
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'Shared%';

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN     "sharedBy" TEXT;

-- CreateTable
CREATE TABLE "SharedItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "memory" TEXT,
    "who" TEXT,
    "date" TEXT,
    "place" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "SharedItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SharedPhoto" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "originalPath" TEXT NOT NULL,
    "thumbnailPath" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "takenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SharedPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SharedItem_deletedAt_approvedAt_idx" ON "SharedItem"("deletedAt", "approvedAt");

-- CreateIndex
CREATE INDEX "SharedPhoto_itemId_idx" ON "SharedPhoto"("itemId");

-- AddForeignKey
ALTER TABLE "SharedPhoto" ADD CONSTRAINT "SharedPhoto_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SharedItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

