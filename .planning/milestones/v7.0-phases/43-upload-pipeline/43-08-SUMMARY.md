---
phase: 43-upload-pipeline
plan: 08
status: complete
requirements-completed: []
key-files:
  created:
    - src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts
    - src/types/exifr-lite.d.ts
    - src/__tests__/components/prepare-image.test.ts
  modified: []
completed: 2026-12-11
---

# 43-08 SUMMARY: browser upload preparation module

Built `prepare-image.ts`, the client-side module the upload form (43-09) calls per file. HEIC package used: heic-to@1.6.7.

## Delivered

- Pure helpers: `computeTargetSize`, `isHeicBrand`, `isHeicLike`, `classifyResponse`, `reasonCopy`, `PrepareError`, plus constants (`MAX_EDGE` 2400, `TARGET_BYTES` 3.8 MB, `JPEG_QUALITIES`, `SCALE_STEP`, `MIN_EDGE`).
  - `classifyResponse` checks `status === 413` before parsing any body.
  - Retry-After is clamped to 1000..120000 ms and defaults to 60000.
- `prepareFile`:
  1. Reads `DateTimeOriginal` from the original file with `reviveValues: false`.
  2. Detects HEIC by brand, MIME or extension.
  3. Decodes with `imageOrientation: "from-image"`, with an HTMLImageElement fallback.
  4. Resizes to a 2400 long edge on a white-filled canvas.
  5. Encodes JPEG at 0.9, 0.8, 0.7, then 0.85x scale steps at 0.8, down to the 600 px minimum edge.
  6. Calls `bitmap.close()` and shrinks the canvas in `finally`.
- heic-to is loaded only through `await import("heic-to")`. `onConverterLoading` fires once per page session.
- `src/types/exifr-lite.d.ts` types the exifr lite deep import.

## Commits

- 8f318cd: helpers, response classification, exifr shim (Task 1)
- 35cd1f0: prepareFile pipeline and tests (Task 2)

## Verification

- `bunx vitest run src/__tests__/components/prepare-image.test.ts`: 54 passed.
- `bun run test`: 54 files, 887 tests passed.
- `bun run lint`: clean.
- `bun run typecheck`: clean.
- Acceptance greps: `reviveValues: false` 1, `imageOrientation: "from-image"` 1, lazy converter import 1, static converter import 0, hex literals 0, `Upload failed` 0, `status === 413` 1.

## Deviations

- Added a `BlobPart` cast in the test to satisfy typecheck (Uint8Array typing). No other deviations.

## Notes

- The browser decode/encode paths run against stubbed globals in unit tests. Real-device behavior (iPhone HEIC, memory) is deferred to 43-11 UAT.
- REQUIREMENTS.md was not touched; UPL-01 and UPL-04 remain Pending.

## Self-Check: PASSED
