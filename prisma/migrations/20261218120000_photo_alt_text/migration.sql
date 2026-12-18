-- Phase 49 (QUAL-09, D-17): Photo alt-text and review-state columns (altText, captionSuggestion, altGeneratedAt, altReviewedAt, altRequestedAt, altAttemptedAt).
-- Hand-authored; applied by the owner's go in plan 49-16 with `bunx prisma migrate deploy`, never automatically.
-- Additive only. Apply it BEFORE the deploy of code that selects these columns (D-18 gate 1): unlike the soft-delete migration, the new code fails without them.
-- PRE-CHECK (read-only; none of the six columns may exist yet):
-- SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Photo' AND column_name IN ('altText', 'captionSuggestion', 'altGeneratedAt', 'altReviewedAt', 'altRequestedAt', 'altAttemptedAt');
-- AlterTable
ALTER TABLE "Photo" ADD COLUMN "altAttemptedAt" TIMESTAMP(3), ADD COLUMN "altGeneratedAt" TIMESTAMP(3), ADD COLUMN "altRequestedAt" TIMESTAMP(3), ADD COLUMN "altReviewedAt" TIMESTAMP(3), ADD COLUMN "altText" TEXT, ADD COLUMN "captionSuggestion" TEXT;
