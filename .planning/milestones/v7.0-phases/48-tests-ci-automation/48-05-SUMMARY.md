---
phase: 48-tests-ci-automation
plan: 05
subsystem: tests
tags: [tests, tautology-removal, public-pages, lightbox, footer]
requires: ["48-04"]
provides:
  - "Homepage and /photos render tests against mocked published-only readers"
  - "AlbumPhotoGrid and Lightbox render tests (PHOTOS-03)"
  - "Public layout footer backlink render test"
affects: [48-06, 48-07]
key-files:
  created: [src/__tests__/lib/public-photo-pages.test.tsx, src/__tests__/components/album-photo-grid.test.tsx, src/__tests__/components/public-layout-footer.test.tsx]
  modified: [src/__tests__/prod-readiness.test.ts]
requirements-completed: [QUAL-01]
completed: 2026-12-17
---

# Phase 48 Plan 05: public-surface source scans replaced by render behaviour Summary

Homepage, /photos, grid, lightbox and footer are now verified by rendering; the Phase 38 scans and the backlink scan are deleted from prod-readiness.test.ts.

## Commits
- db0bf7a test(48-05): homepage and /photos render behaviour replaces page-wiring scans
- 447579c test(48-05): grid and lightbox render behaviour replaces PHOTOS-03 source scans
- 36676ae test(48-05): footer render behaviour replaces the backlink source scan

## Deleted test -> cover
| Deleted | Cover |
|---|---|
| homepage getFeaturedPhotos scan | public-photo-pages: renders returned photos, empty copy, no Prisma |
| /photos getPublicUncollectedPhotos scan | public-photo-pages: uncollected photo rendered |
| /photos getPublicAlbumCards scan | public-photo-pages: card link, cover, count |
| album-photo-grid no title + generic alt | album-photo-grid.test: leaky objects, DOM has no title/caption |
| lightbox no title/caption + generic alt | album-photo-grid.test: lightbox open, alt + no leak |
| lightbox counter | album-photo-grid.test: 1 / 2, ArrowRight 2 / 2, Escape closes, overflow reset |
| Digital Solutions backlink scan | public-layout-footer.test: one link, href, target, rel |

## Evidence
- RED proofs (reverted, src diff clean): `length > 5` failed the homepage render test; counter `currentIndex` (no +1) failed 2 lightbox tests; dropping `rel` failed the footer test.
- Gate: lint 0 warnings, typecheck 0, tests 109 files / 1828 tests pass.
- Hermetic rehearsal (0 `.env*`): exit=0, 1033/1033 static pages, no warn/error lines.
- Guardrails nav-footer.test.tsx and public-exposure.test.ts unchanged. nav-footer FOOT-01 still scans layout source; left as is (outside D-10 target files).

## Deviations from Plan
None.

## Known Stubs
None.

## Self-Check: PASSED
