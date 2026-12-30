---
phase: 43-upload-pipeline
plan: 13
status: complete
---

# 43-13 SUMMARY: production thumbnail backfill (D-03)

## Task 1: fresh dry run and owner approval

`bun run scripts/regen-thumbnails.ts`, run on the main tree at c5625ed, read-only:
`total=19 wrote=0 wouldWrite=19 legacySource=0 failed=0`.

The owner was told about the scope and the cache before approving:
- **Scope:** only the 19 thumbnail objects are overwritten. Nothing is deleted, and originals, medium images and the DB are untouched.
- **Cache:** browsers and Vercel's CDN cache `/api/images` thumbnails as immutable for 1 year.

Owner reply: "2". Read as approval of question 2 (run the backfill) only. The milestone ref push (question 1) was not approved and stays deferred.

## Task 2: apply and verify

`bun run scripts/regen-thumbnails.ts --apply`:
`total=19 wrote=19 wouldWrite=0 legacySource=0 failed=0`, runtime 9 s, no re-run needed.

- **Widths:** most are 800 wide.
- **Narrower originals:** five photos keep their original width because `withoutEnlargement` is on: 540, 640, 719, 720 and 720.
- **Spot checks** (R2 GetObject, decoded with sharp, CDN bypassed):
  - a7421376-…: 800x1200 webp
  - 2c332fd7-…: 800x600 webp
  - f77dbd54-…: 800x1067 webp
  - 56ffe944-…: 540x720 webp (original narrower than 800)

## Owner follow-ups

- **Stale cached thumbnails:** the 1-year immutable cache may keep showing the old 400px thumbnails to some viewers until it expires. A Vercel cache purge is optional and the owner's call; Phase 44 owns the cache headers.
- **Milestone ref:** `git push origin milestone/v7.0-hardening` (38d3442 → c5625ed, fast-forward) is deferred until the owner's go.
