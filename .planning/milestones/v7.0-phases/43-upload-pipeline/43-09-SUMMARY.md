---
phase: 43-upload-pipeline
plan: 09
status: complete
requirements-completed: []
key-files:
  created:
    - src/__tests__/components/upload-form.test.tsx
  modified:
    - src/app/(dashboard)/dashboard/photos/upload/upload-form.tsx
completed: 2026-12-11
---

# 43-09 SUMMARY: upload form rewrite

Rewrote `upload-form.tsx` to the approved 43-UI-SPEC.

## Delivered

- Browser prep per file (`prepareFile`), then upload, strictly one at a time. `takenAt` is sent only when present. The title is the file name without its extension.
- Blob URLs (UPL-06): one per non-HEIC file, created in an effect keyed on the selection. They are revoked on reselection, at batch end for done files, and on unmount. There is no `createObjectURL` in render.
- Per-tile states with icon and caption: Preparing, Converting, Loading converter..., Uploading, Uploaded, Failed. HEIC files get the `bg-muted` file-name tile.
- Overall `Progress` with an `aria-live` caption, a failure panel (`role="alert"`) listing `{name}: {reason}`, a success panel and an uploaded grid built from the server thumbnail URLs.
- "View all photos" is now a `next/link` `Link`.
- Retry failed (D-05):
  - It re-sends only the failed files.
  - It shows a count when there is more than one failure.
  - It uses the outline variant and is disabled while busy.
  - Successes accumulate across runs.
- Daily limit: the batch stops and the remaining files are marked failed. The daily copy is shown once above the list when more than one file hit it.
- Burst limit: the form pauses for Retry-After (60 s by default) with the `UPLOAD_COPY.burstPause` caption, then re-sends the same prepared FormData without re-preparing. A second burst limit fails that file, and the form pauses again before the next file.
- The dead error state, the `"Upload failed"` fallback and index keys are gone.
- Limit handling branches on the response `code`, never on message text.

## Commit

- 3647eb3: form and tests, one commit.

## Verification

- `bunx vitest run src/__tests__/components/upload-form.test.tsx`: 24 passed (upload-page test also green).
- `bun run test`: 55 files, 911 tests passed.
- `bun run lint`: clean.
- `bun run typecheck`: clean.
- Acceptance greps: forbidden strings, weights, gradients, hex and `<a ` give 0; `createObjectURL` 1 (inside the effect); `role="alert"` 1.

## Deviations

- Tasks 1 and 2 were committed together as one commit. The limit and retry logic lives in the same `runBatch` function, so I did not split it.
- One eslint-disable (`react-hooks/set-state-in-effect`) sits on the `setPreviewUrls` mirror in the blob URL effect. It carries an inline justification.
- The collection-selected `collectionId` path is not unit-tested, because Radix Select is impractical in happy-dom. Only the absent case is covered.

## Notes

- Real-device behaviour (iPhone HEIC, 375px layout) is left to 43-11 UAT.
- REQUIREMENTS.md was not touched; UPL-xx remain Pending.

## Self-Check: PASSED
