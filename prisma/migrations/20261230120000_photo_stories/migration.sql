-- Phase 52 (STORY-01 to STORY-06): what a photo shows, when and where, and who is in it.
-- Additive only: the live site keeps working before and after it runs.
-- Apply it BEFORE merging the code that reads these columns, on the owner's go, with `bunx prisma migrate deploy`.
-- PRE-CHECK (read-only; no rows expected):
-- SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND ((table_name = 'Photo' AND column_name LIKE 'story%') OR table_name = 'PhotoPerson');

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN "storyCaption" TEXT, ADD COLUMN "storyDate" TEXT, ADD COLUMN "storyPlace" TEXT;

-- CreateTable
CREATE TABLE "PhotoPerson" (
    "id" TEXT NOT NULL,
    "photoId" TEXT NOT NULL,
    "personId" TEXT,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "PhotoPerson_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PhotoPerson_personId_idx" ON "PhotoPerson"("personId");

-- CreateIndex
CREATE UNIQUE INDEX "PhotoPerson_photoId_personId_key" ON "PhotoPerson"("photoId", "personId");

-- AddForeignKey
ALTER TABLE "PhotoPerson" ADD CONSTRAINT "PhotoPerson_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
