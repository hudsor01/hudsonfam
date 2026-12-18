-- Phase 47 (DATA-04, D-02, D-03, D-20): user foreign keys (Photo.uploadedById RESTRICT; Photo.deletedById, Collection.createdById, InviteToken.createdBy, InviteToken.usedById SET NULL) plus the two owner-approved data fixes.
-- Hand-authored; applied by the owner's go in plan 47-16 with `bunx prisma migrate deploy`, never automatically.
-- Runs as one transaction: data fixes first, then guards, then constraints, so a guard failure rolls the data fixes back too.
-- InviteToken.consumedAt records consumption explicitly, so clearing usedById (the orphan fix below, or the SET NULL FK when a
-- user is deleted) never re-arms a consumed invite.
-- PRE-CHECK (read-only; the first three must return 0, the last two are the counts the D-20 fixes repair):
-- SELECT count(*) AS orphan_photos FROM "Photo" p LEFT JOIN "user" u ON u.id = p."uploadedById" WHERE u.id IS NULL;
-- SELECT count(*) AS orphan_collections FROM "Collection" c LEFT JOIN "user" u ON u.id = c."createdById" WHERE c."createdById" IS NOT NULL AND u.id IS NULL;
-- SELECT count(*) AS orphan_invite_creators FROM "InviteToken" i LEFT JOIN "user" u ON u.id = i."createdBy" WHERE u.id IS NULL;
-- SELECT count(*) AS orphan_invite_users FROM "InviteToken" i LEFT JOIN "user" u ON u.id = i."usedById" WHERE i."usedById" IS NOT NULL AND u.id IS NULL;
-- SELECT count(*) AS duplicate_sort_groups FROM (SELECT "collectionId", "sortOrder" FROM "CollectionPhoto" GROUP BY 1, 2 HAVING count(*) > 1) d;

-- AlterTable: explicit consumption marker, backfilled from every finalized invite BEFORE any usedById is cleared.
ALTER TABLE "InviteToken" ADD COLUMN "consumedAt" TIMESTAMP(3);
UPDATE "InviteToken" SET "consumedAt" = COALESCE("usedAt", CURRENT_TIMESTAMP) WHERE "usedById" IS NOT NULL;

-- D-20 fix 1: the orphan InviteToken.usedById values (2 in production on 2026-12-14) become NULL; the invites stay consumed
-- (consumedAt above) and are also expired.
UPDATE "InviteToken" i SET "usedById" = NULL, "expiresAt" = LEAST(i."expiresAt", CURRENT_TIMESTAMP)
WHERE i."usedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = i."usedById");

-- D-20 fix 2: renumber only collections that have duplicate positions (2 in production), keeping (sortOrder, id) order.
UPDATE "CollectionPhoto" cp SET "sortOrder" = r.rn - 1
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "collectionId" ORDER BY "sortOrder", "id") AS rn
  FROM "CollectionPhoto"
  WHERE "collectionId" IN (
    SELECT "collectionId" FROM "CollectionPhoto" GROUP BY "collectionId", "sortOrder" HAVING count(*) > 1
  )
) r
WHERE cp."id" = r."id" AND cp."sortOrder" <> r.rn - 1;

-- Guards
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Photo" p WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = p."uploadedById")) THEN
    RAISE EXCEPTION 'Photo.uploadedById references missing users; reassign those photos first';
  END IF;
  IF EXISTS (SELECT 1 FROM "Photo" p WHERE p."deletedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = p."deletedById")) THEN
    RAISE EXCEPTION 'Photo.deletedById references missing users';
  END IF;
  IF EXISTS (SELECT 1 FROM "Collection" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = c."createdById")) THEN
    RAISE EXCEPTION 'Collection.createdById references missing users';
  END IF;
  IF EXISTS (SELECT 1 FROM "InviteToken" i WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u."id" = i."createdBy")) THEN
    RAISE EXCEPTION 'InviteToken.createdBy references missing users';
  END IF;
END $$;

-- AlterTable
ALTER TABLE "InviteToken" ALTER COLUMN "createdBy" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InviteToken" ADD CONSTRAINT "InviteToken_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InviteToken" ADD CONSTRAINT "InviteToken_usedById_fkey" FOREIGN KEY ("usedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
