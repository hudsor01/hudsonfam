-- Phase 47 (DATA-04, D-05): Postgres enums for user.role, Collection.kind and InviteToken.role, converted in place; drop the redundant Photo_uploadedById_idx (43 IN-03) and InviteToken_token_idx.
-- Hand-authored; applied by the owner's go in plan 47-15 with `bunx prisma migrate deploy`, never automatically.
-- Columns are converted with ALTER COLUMN ... TYPE ... USING (never dropped); the guards abort the whole migration on any value outside the enum.
-- PRE-CHECK (read-only; every value must be one of the enum members, or the owner approves a data fix first):
-- SELECT role, count(*) FROM "user" GROUP BY role ORDER BY 2 DESC;
-- SELECT kind, count(*) FROM "Collection" GROUP BY kind;
-- SELECT role, count(*) FROM "InviteToken" GROUP BY role;

-- Guards
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "user" WHERE "role" IS NOT NULL AND "role" NOT IN ('owner', 'admin', 'member')) THEN
    RAISE EXCEPTION 'user.role has values outside (owner, admin, member); fix them before this migration';
  END IF;
  IF EXISTS (SELECT 1 FROM "Collection" WHERE "kind" NOT IN ('album', 'surface')) THEN
    RAISE EXCEPTION 'Collection.kind has values outside (album, surface); fix them before this migration';
  END IF;
  IF EXISTS (SELECT 1 FROM "InviteToken" WHERE "role" NOT IN ('member', 'admin', 'owner')) THEN
    RAISE EXCEPTION 'InviteToken.role has values outside (member, admin, owner); fix them before this migration';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('owner', 'admin', 'member');

-- CreateEnum
CREATE TYPE "CollectionKind" AS ENUM ('album', 'surface');

-- CreateEnum
CREATE TYPE "InviteRole" AS ENUM ('member', 'admin', 'owner');

-- AlterTable
ALTER TABLE "user" ALTER COLUMN "role" TYPE "UserRole" USING ("role"::text::"UserRole");

-- AlterTable
ALTER TABLE "Collection" ALTER COLUMN "kind" DROP DEFAULT;
ALTER TABLE "Collection" ALTER COLUMN "kind" TYPE "CollectionKind" USING ("kind"::text::"CollectionKind");
ALTER TABLE "Collection" ALTER COLUMN "kind" SET DEFAULT 'album';

-- AlterTable
ALTER TABLE "InviteToken" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "InviteToken" ALTER COLUMN "role" TYPE "InviteRole" USING ("role"::text::"InviteRole");
ALTER TABLE "InviteToken" ALTER COLUMN "role" SET DEFAULT 'member';

-- DropIndex (prefix of Photo_uploadedById_createdAt_idx)
DROP INDEX "Photo_uploadedById_idx";

-- DropIndex (duplicates the InviteToken_token_key unique index)
DROP INDEX "InviteToken_token_idx";
