---
phase: 48-tests-ci-automation
plan: 06
subsystem: tests
tags: [tests, tautology-removal, dashboard, seo, build-gate]
requires: ["48-05"]
provides:
  - "Featured and album edit page render tests"
  - "Behavioural noindex metadata test"
  - "no-constant-copies guard"
affects: [48-07]
key-files:
  created: [src/__tests__/lib/dashboard-collection-pages.test.tsx, src/__tests__/lib/no-constant-copies.test.ts]
  modified: [src/__tests__/components/photo-actions.test.tsx, src/__tests__/lib/dashboard-photos-page.test.tsx, src/__tests__/prod-readiness.test.ts, src/__tests__/lib/noindex-metadata.test.ts, src/__tests__/production-bugs.test.ts, src/__tests__/lib/collection-actions.test.ts, src/__tests__/api/photos-upload-atomic.test.ts]
requirements-completed: [QUAL-01, QUAL-02]
completed: 2026-12-17
---

# Phase 48 Plan 06: dashboard/noindex/production-bugs scans replaced Summary

The remaining stand-in source scans are gone: dashboard pages and noindex are verified by rendering/evaluating exports, the connection() scan is replaced by the CI build gate (mutation-proven), and test-local copies of production constants are removed and guarded.

## Commits
- c6ebedf test(48-06): dashboard page and menu behaviour replaces the Phase 39 source scans
- f5fc54d test(48-06): evaluate exported metadata for noindex instead of scanning source
- e8890cf test(48-06): drop production-bugs source scans covered by the build gate and upload tests; import real constants

## Deleted test -> cover
| Deleted | Cover |
|---|---|
| prod-readiness: photo-actions no publish toggle | photo-actions.test: owner menu has no publish control |
| prod-readiness: upload-form published=true | upload-form.test existing published 'true' assertion |
| prod-readiness: photos/page featured link, no Untitled | dashboard-photos-page.test: href + title:null alt "Photo" |
| prod-readiness: featured/page identifiers | dashboard-collection-pages.test: grid/picker props |
| prod-readiness: albums/[id] identifiers | dashboard-collection-pages.test: owner picker, member read-only, notFound |
| noindex regex scans (7 + 3) | noindex-metadata.test evaluates exported metadata / generateMetadata |
| production-bugs: 9 connection() page scans | CI `prisma validate · build` (mutation proof below) |
| production-bugs: route MIME scan | photos-upload-validation.test (JPEG declared heic accepted; HEIC/SVG/text rejected) |
| local PUBLIC_PHOTOS_TAG copies (2) | import from @/lib/cache-tags + no-constant-copies guard |

## Evidence
- Mutation build (clone only): removing `await connection()` from the homepage while leaving the import failed only on TS6133 (wrong reason, discarded). Removing the call and import failed the hermetic build with `Error occurred prerendering page "/"` (PrismaClientKnownRequestError, ECONNREFUSED), exit=1. Fresh clone of the committed HEAD: exit=0, 1033/1033 static pages, no warn/error lines, 0 `.env*` files. Mutation proof covers the homepage only; other pages with the same pattern are guarded by the same build mechanism but were not individually mutated.
- RED proofs (reverted, `git diff --quiet src/app` clean): album `readOnly={false}` failed the member case; dashboard layout `follow: true` failed noindex test; planted `const FEATURED_MAX = 10;` in a probe test failed the guard (probe removed, status clean).
- Final describes: prod-readiness: Auth -- Invite Token Flow, v5.0 Prune Guard. production-bugs: Auth guard enforcement, Invite token security, Photo upload validation (sniff only), Database schema field alignment.
- Gate: lint 0 warnings, typecheck 0, tests 111 files / 1820 tests pass.

## Deviations from Plan
None. (The first mutation attempt was redone so the failure came from the prerender, not an unused import.)

## Known Stubs
None.

## Self-Check: PASSED

## Orchestrator addendum: connection() coverage across all nine pages

The executor proved the mutation only for `/`. The orchestrator then removed `connection()` and its import from each of the other eight pages the deleted scan listed. Each page was mutated alone in a clone without `.env*`, and built with the CI placeholder env and `DATABASE_URL` unset.

| Page | Build | Route table vs unmutated build |
|------|-------|--------------------------------|
| `(public)/photos/page.tsx` | exit 1, `Error occurred prerendering page "/photos"` | n/a (build fails) |
| `(public)/photos/[album]/page.tsx` | exit 0 | identical |
| `(dashboard)/dashboard/page.tsx` | exit 0 | identical |
| `(dashboard)/dashboard/photos/page.tsx` | exit 0 | identical |
| `(dashboard)/dashboard/photos/albums/page.tsx` | exit 0 | identical |
| `(dashboard)/dashboard/photos/albums/[id]/page.tsx` | exit 0 | identical |
| `(dashboard)/dashboard/photos/upload/page.tsx` | exit 0 | identical |
| `(dashboard)/dashboard/members/page.tsx` | exit 0 | identical |

On the seven pages that still build, `connection()` changes nothing at build time. They are already dynamic through `requireRole` (request headers) or dynamic route params, and the full route tables (`◐` partial prerender) match the unmutated build line for line. On `/` and `/photos`, the only pages where it decides whether the page renders at build, removing it fails the `prisma validate · build` job. Deleting the scan therefore lost no behavioural coverage.
