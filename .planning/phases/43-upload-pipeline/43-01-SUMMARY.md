---
phase: 43-upload-pipeline
plan: 01
subsystem: upload
tags: [upload, pure-helpers, tdd, branch]
requires: []
provides:
  - upload-constants (MAX_FILE_SIZE, UPLOAD_COPY)
  - sniffImageType
  - parseTakenAt / exifDateToTakenAt
  - checkUploadLimits / chicagoDayStart / nextChicagoDayStart
affects: [43-02, 43-08, 43-09]
key-files:
  created:
    - src/lib/upload-constants.ts
    - src/lib/image-sniff.ts
    - src/lib/taken-at.ts
    - src/lib/upload-limits.ts
    - src/__tests__/lib/image-sniff.test.ts
    - src/__tests__/lib/taken-at.test.ts
    - src/__tests__/lib/upload-limits.test.ts
decisions:
  - "takenAt stored as wall-clock in a UTC-labelled Date (D-06); null when absent (D-07)"
  - "Daily limit window is the America/Chicago calendar day, computed with Intl (no date library)"
metrics:
  tests: 64
  completed: 2026-12-11
---

# Phase 43 Plan 01: Pure upload helpers Summary

Four pure, client-safe helper modules (constants and copy, magic-byte sniff, takenAt rule, Chicago-day burst/daily limits) with 64 passing tests; typecheck and lint clean.

## Commits
- 2d0b2c0 feat(43-01): upload constants and magic-byte sniff (UPL-01, UPL-02)
- 467b45b feat(43-01): takenAt wall-clock rule (UPL-04, D-06)
- 5e784ca feat(43-01): per-user burst and daily upload limits (UPL-03)

## Branch
Branch `phase/43-upload-pipeline` was created by the owner, base 38d3442. The catch-up merge of origin/main (69978dd) is the OWNER's commit 1f7e6e6, made by the owner because permissions blocked the executor from running the branch switch and merge-base check. The executor did not run the merge.

## Deviations from Plan
- Branch creation and catch-up merge were done by the owner, not the executor (see above).
- Tasks 2 and 3: the implementation was written before observing the RED run (only Task 1 RED was observed failing). Tests were then run and pass.

## Known Stubs
None.

## Self-Check: PASSED
All 7 files exist; commits 2d0b2c0, 467b45b, 5e784ca exist. Owner's .gitignore, CLAUDE.md, package.json untouched and unstaged.
