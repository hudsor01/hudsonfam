---
phase: 43-upload-pipeline
plan: 10
subsystem: upload
tags: [thumbnails, backfill, r2, script, d-03]
requires: [43-03, 43-09]
provides:
  - planThumbnailRegen + runThumbnailRegen (injected I/O, tested)
  - scripts/regen-thumbnails.ts (dry run by default, --apply to write)
affects: [43-13]
key-files:
  created:
    - src/lib/thumbnail-regen.ts
    - src/__tests__/lib/thumbnail-regen.test.ts
    - scripts/regen-thumbnails.ts
decisions:
  - "Legacy /data/ originals fall back to the medium key via resolveImageKey"
  - "No package.json script added (owner-held)"
metrics:
  tests_full_suite: 917
  completed: 2026-12-11
---

# Phase 43 Plan 10: Thumbnail backfill tooling Summary

Regen core with injected I/O (sequential, per-photo try/catch, never deletes, logs no endpoint/credentials) plus a thin bun script wired to prisma cursor paging and S3 Get/Put with `buildThumbnail`. Dry run against production executed read-only on the main tree.

## Commits
- 875e15b feat(43-10): thumbnail regen core (D-03)
- f04edf5 feat(43-10): regen-thumbnails script (dry run by default, --apply to write) (D-03)

## Dry run (production, read-only)
Command: `bun run scripts/regen-thumbnails.ts` (no `--apply`). No PutObject, DeleteObjects or DB write was sent.

Dry run: total=19 wrote=0 wouldWrite=19 legacySource=0 failed=0

- Failed ids: none. Legacy (/data/) count: 0 (all 19 originals are R2-era keys).
- Sample lines:
  - would write 25cf8ae6-0ada-4ff4-9a98-54fa6f298747 720x960 104216 bytes
  - would write 2c332fd7-4ded-4201-a32e-2af9faf269c7 800x600 65150 bytes
  - would write 3239a7b9-7b52-449b-bfe4-9618bff08235 800x600 79738 bytes
- Runtime: not captured (completed well within the tool timeout, exit 0).

Awaiting owner approval of `--apply` in 43-13 (after merge to production).

## Verification
- `bunx vitest run src/__tests__/lib/thumbnail-regen.test.ts`: 6 passed
- `bun run test`: 56 files, 917 tests passed
- `bun run lint`: clean
- `bun run typecheck`: clean
- Grep gates: no DeleteObject in script/core; `process.argv.includes("--apply")` present once.

## Deviations from Plan
None. Tests and implementation were written in the same step (RED not observed separately).

## Known Stubs
None.

## Notes
Requirements (UPL-01) left Pending in REQUIREMENTS.md per instructions. Thumbnail responses are cached immutable for 1 year, so old 400px copies may persist until cache purge (Phase 44 owns cache headers).

## Self-Check: PASSED
