-- Phase 43 (UPL-05, D-10): Collection.coverPhotoId foreign key (ON DELETE SET NULL) and the upload-count index.
-- Hand-authored; applied by the owner (plan 43-06) with `npx prisma migrate deploy`, never automatically.
-- PRE-CHECK (read-only; must return 0 rows, or the owner approves a data fix first):
-- SELECT c."id", c."coverPhotoId" FROM "Collection" c LEFT JOIN "Photo" p ON p."id" = c."coverPhotoId" WHERE c."coverPhotoId" IS NOT NULL AND p."id" IS NULL;

-- CreateIndex
CREATE INDEX "Photo_uploadedById_createdAt_idx" ON "Photo"("uploadedById", "createdAt");

-- CreateIndex
CREATE INDEX "Collection_coverPhotoId_idx" ON "Collection"("coverPhotoId");

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_coverPhotoId_fkey" FOREIGN KEY ("coverPhotoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
