---
phase: 48-tests-ci-automation
plan: 04
subsystem: tests
tags: [tests, tautology-removal, seo, images, memorial]
requires: ["48-03"]
provides:
  - "Memorial generateMetadata and render behaviour tests"
  - "EXIF orientation on all upload outputs and buildThumbnail; single-decode spy test"
  - "Sitemap memorial priority test"
affects: [48-05, 48-06, 48-07]
key-files:
  created: [src/__tests__/lib/memorial-page.test.tsx, src/__tests__/lib/images-single-decode.test.ts]
  modified: [src/__tests__/lib/images.test.ts, src/__tests__/lib/robots-sitemap.test.ts, src/__tests__/prod-readiness.test.ts]
requirements-completed: [QUAL-01]
completed: 2026-12-17
---

# Phase 48 Plan 04: public-side source scans replaced by behaviour Summary

Memorial metadata and render, image orientation and single decode, and sitemap priority are now verified by execution; the matching prod-readiness string scans are deleted.

## Commits
- 341bf6c test(48-04): memorial metadata and render behaviour replaces its source scans
- 322f85b test(48-04): behavioural image, sitemap and robots coverage replaces source scans

## Deleted test -> cover
| Deleted | Cover |
|---|---|
| memorial hero/no stock/no video/form scan | memorial-page.test.tsx render tests |
| SEO -- Memorial Page (7) | memorial-page.test.tsx generateMetadata + JSON-LD tests |
| images.ts decode/rotate regex | images.test.ts orientation 6 (3 outputs + buildThumbnail), images-single-decode.test.ts |
| image route requiresAuth regex | api/images-auth.test.ts (401 unpublished, published served) |
| SEO -- Sitemap (2) | robots-sitemap.test.ts priority 0.95 + DB-reject fallback |
| robots.txt (3) | robots-sitemap.test.ts robots() toEqual |

## Evidence
- RED proofs (reverted, `git diff --quiet src/app src/lib` exit 0): profile->website and fixed summary card failed the memorial metadata test; removing `.rotate()` in buildThumbnail failed the new orientation case; sitemap priority 0.9 failed the new priority test.
- Gate: lint 0 warnings, typecheck 0, tests 106 files / 1827 tests pass.
- Hermetic rehearsal (0 `.env*`): exit=0, 1033/1033 static pages, no warn/error lines.
- Prune Guard, Phase 38/39 blocks, Invite flow, Digital Solutions test untouched.

## Deviations from Plan
None. (Header comment trimmed to drop bug-fix, SEO and robots items; unused SITE_URL import removed.)

## Known Stubs
None.

## Self-Check: PASSED
