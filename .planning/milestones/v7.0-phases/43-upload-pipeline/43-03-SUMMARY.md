---
phase: 43-upload-pipeline
plan: 03
subsystem: upload
tags: [sharp, single-decode, thumbnails, config, tdd]
requires: [43-02]
provides:
  - processImage single full-resolution decode (40 MP limit, failOn error)
  - ImageDecodeError, IMAGE_SIZES, buildThumbnail
  - Partial R2 write cleanup
affects: [43-04, 43-10]
key-files:
  modified:
    - src/lib/images.ts
    - src/__tests__/lib/images.test.ts
    - src/__tests__/prod-readiness.test.ts
    - next.config.ts
    - src/__tests__/lib/next-config.test.ts
decisions:
  - "Thumbnail is width-only 800 (withoutEnlargement), matching medium semantics"
  - "Server Action bodySizeLimit key deleted; framework default applies"
metrics:
  tests_full_suite: 816
  completed: 2026-12-11
---

# Phase 43 Plan 03: Single-decode pipeline Summary

processImage now decodes once (`sharp(buffer, SHARP_INPUT_OPTIONS).rotate()` fit-inside 2400, raw) and encodes original (q85), medium (1200w, q85) and thumbnail (800w, q80) from the raw buffer; inputs over 40 MP or corrupt are rejected with `ImageDecodeError` before any R2 write, and partial put failures trigger best-effort cleanup then rethrow the original error.

## Commits
- 7dad400 feat(43-03): single-decode sharp pipeline, 40 MP limit, 800px thumbnails, partial-write cleanup (UPL-02, UPL-05)
- chore(43-03): single-decode guard; drop 10mb Server Action body limit (486595e)

## Verification
- `bun run test`: 51 files, 816 tests passed
- `bun run lint`: clean
- `bun run typecheck`: clean

## Deviations from Plan
None. Orientation fixture uses `withMetadata({ orientation: 6 })`; EXIF/GPS fixture uses `withExif`, and the test asserts the fixture carries EXIF before asserting outputs do not. Tests were written together with the implementation (RED not observed separately).

## Known Stubs
None.

## Notes
UPL-01, UPL-02, UPL-05 left Pending in REQUIREMENTS.md per instructions.

## Self-Check: PASSED
