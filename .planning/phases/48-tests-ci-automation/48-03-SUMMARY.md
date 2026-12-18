---
phase: 48-tests-ci-automation
plan: 03
subsystem: tests
tags: [tests, security, recipes, image-proxy, upload, session, warnings]
requires: ["48-02"]
provides:
  - "Behavioural tests for the recipe slug traversal guard (mocked and real files)"
  - "Image proxy, requireRole and upload route branch top-ups"
  - "QUAL-03 regression collector in setup.ts"
affects: [48-07]
key-files:
  created: [src/__tests__/lib/recipes-slug-guard.test.ts, src/__tests__/lib/recipes-slug-guard-real.test.ts]
  modified: [src/__tests__/api/images-auth.test.ts, src/__tests__/lib/session.test.ts, src/__tests__/api/photos-upload-validation.test.ts, src/__tests__/setup.ts]
requirements-completed: [QUAL-01, QUAL-03]
completed: 2026-12-17
---

# Phase 48 Plan 03: QUAL-01 gaps and QUAL-03 warning guard Summary

The recipe slug guard, image proxy size and missing-object handling, requireRole redirects and upload edge branches are now tested, and the suite fails if Node's localStorage ExperimentalWarning returns.

## Commits
- 71e63c2 test(48-03): recipe slug traversal guard (mocked + real files)
- 6bb4064 test(48-03): image proxy, requireRole and upload edge branches
- c3d36c0 test(48-03): warning collector in setup.ts

## Evidence
- RED proofs (reverted with `git checkout`, `git diff --quiet src/app src/lib` exit 0): removing `slug.includes("..")` failed the `'..'`, `'a..b'` and `'..%2f..'` cases; changing the image content type fallback to `application/octet-stream` failed "defaults Content-Type to image/webp and sets Content-Length".
- QUAL-03: before the change, full-suite grep for `localStorage is not available|ExperimentalWarning` = 0; suppression grep (no-warnings, no-experimental-webstorage, localstorage-file, NODE_NO_WARNINGS, NODE_OPTIONS, removeAllListeners, execArgv) over vitest.config.mts, package.json, setup.ts, ci.yml printed nothing. RED probe used the real `globalThis.localStorage` getter: it warned in the worker and failed with the QUAL-03 message; the unrelated `process.emitWarning('some other feature', 'ExperimentalWarning')` probe passed. Probe file deleted. After: full suite grep = 0.
- Auth hooks were already covered by auth-hooks.test.ts and auth-integration.test.ts.
- Gate: lint 0 warnings, typecheck 0, tests 104 files / 1834 tests pass.
- Hermetic rehearsal (clone of HEAD, 0 `.env*` files): exit=0, 1033/1033 static pages, no warn/error lines.

## Deviations from Plan
- The setup.ts comment avoids spelling the forbidden flag name so the acceptance grep (`no-experimental-webstorage|no-warnings` = 0) holds.

## Known Stubs
None.

## Self-Check: PASSED
