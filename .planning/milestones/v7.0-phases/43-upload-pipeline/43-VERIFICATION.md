---
phase: 43-upload-pipeline
verified: 2026-12-11T19:05:00Z
status: passed
score: 5/5 roadmap success criteria verified (UPL-01..06 all satisfied)
overrides_applied: 0
---

# Phase 43: Upload Pipeline Verification Report

**Phase Goal:** Family members can upload real phone photos reliably and safely, and uploads and deletes never leave orphans
**Verified:** 2026-12-11T19:05:00Z
**Status:** passed
**Re-verification:** No, this is the initial verification

Code under test: HEAD of `phase/43-upload-pipeline` (415c277). `git diff --stat c5625ed HEAD` touches only `.planning/`, so the verified code is byte-identical to merge commit c5625ed on `origin/main`. Local `main` is stale (25b6012), but `origin/main` = c5625ed.

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | A 12 MB phone JPEG and an iPhone HEIC both upload. The browser resizes to about 2400px, the server rejects HEIC/HEIF, and an oversized request shows a clear message | VERIFIED | `prepare-image.ts:14-26` (long edge capped at 2400), `:310-349` (JPEG under 3.8 MiB, quality loop then scale loop), `:351-368` (byte-routed HEIC: native decode first, then lazy `heic-to` at `:232-258`). Server: `image-sniff.ts:7-49` returns null for an `ftyp` HEIC box, and `route.ts:207-209` returns 400. Size: `route.ts:97-103` (Content-Length precheck) and `:169-171` (file.size), both returning `UPLOAD_COPY.tooLarge` with 413. Client: `prepare-image.ts:140` maps any 413, including the platform's non-JSON body, to too_large before reading the body. UAT steps 3, 4 and 6 (12 MB JPEG to 1800x2400; Chrome HEIC through the converter; HEIC POST to 400; 5 MB to 413). |
| 2 | Bytes that are not JPEG/PNG/WebP/GIF are rejected whatever type is declared, and sharp runs with an input-pixel limit and one full-resolution decode | VERIFIED | `route.ts:206-209` sniffs the buffer and never reads `file.type` (grep confirms no `file.type` in server code). `images.ts:91-99`: `limitInputPixels` = 2400*2400 and `failOn: "error"`. `images.ts:149-158` decodes the input once to raw, and `:180-190` encodes all three outputs from that raw buffer. Guard: `prod-readiness.test.ts:88-98` requires exactly one `sharp(buffer`. Tests at `images.test.ts:150-207` cover 2401x2400, 42 MP, truncated JPEG and random bytes, each rejected before any put. |
| 3 | Going over the per-user rate limit or the daily cap returns a clear error | VERIFIED | `upload-limits.ts:84-121`: 30 per rolling 60 s for everyone, and 300 per America/Chicago day with the owner exempt. `route.ts:174-183` returns 429 `{error, code}` with `Retry-After`. Copy is in `upload-constants.ts:24-26`. Client: daily stops the batch (`upload-form.tsx:254-259`); burst pauses and resends (`:239-247`). Tests in `photos-upload-limits.test.ts` (11) and `upload-limits.test.ts` (DST table). UAT step 8 exercised burst live (60 s pause, then auto-resume); daily is unit-tested only. |
| 4 | Uploaded photos record `takenAt` from EXIF under the documented timezone rule | VERIFIED | `prepare-image.ts:197-216` reads DateTimeOriginal from the original file before re-encode, with `reviveValues:false` and the block-level `exif.pick` (fix 938a073). `taken-at.ts:13-32`: strict format, rejects impossible dates such as Feb 30, range 1900 to now+1d, stored as a UTC-labelled wall-clock value. `route.ts:249`. Rule documented at `PROJECT.md:110`; WR-04 is gone from STATE.md. Real-library test `exifr-lite-real.test.ts:22-37`. UAT: JPEG 2024-07-04 09:15:30, HEIC 2019-06-08 14:41:20, iPhone 2017-11-30 18:56:11, all matching. |
| 5 | A failed upload or delete leaves no orphaned R2 objects or DB rows, deleting a cover photo clears `coverPhotoId` via FK, and the preview creates and revokes one blob URL per file | VERIFIED (see the residual-risk note under Gaps Summary) | **Upload:** every DB read (limits, sortOrder) runs before `processImage` (`route.ts:174-195`, CR-01 fix). `processImage` removes partial writes (`images.ts:179-199`). The Photo row and its CollectionPhoto link are one nested create (`route.ts:237-255`), and a failure triggers a compensating `deleteImageFiles` (`:256-276`). **Delete:** DB first, then best-effort R2 (`dashboard-actions.ts:92-112`); P2025 is handled (`:94-99`). **FK:** `schema.prisma:41` (`onDelete: SetNull`), migration `20261211120000_cover_photo_fk_upload_index`. 43-06 confirmed `pg_constraint confdeltype = n`; UAT step 9 cleared the cover live. **Blob URLs:** created only in the change handler (`upload-form.tsx:129-141`) and tracked in `liveUrlsRef`. They are revoked on reselection (`:131`), after upload (`:271-273`), on preview error (`:120-123`) and on unmount (`:99-116`). Seven lifecycle tests, including StrictMode and no double revoke. |

**Score:** 5/5 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/app/api/photos/route.ts` | Validation, limits, atomic create | VERIFIED | Check order: 401, banned 403, Content-Length 413, collection 404/403/409, file.size 413, 429, sortOrder, sniff 400, decode 400/413, create. |
| `src/lib/images.ts` | Single decode, pixel limit, 2400 fit-inside, 800 thumbnail, partial-write cleanup | VERIFIED | Wired from the route, `scripts/regen-thumbnails.ts` and `round-trip-verify.ts` |
| `src/lib/upload-limits.ts` / `upload-constants.ts` | Burst/daily limits, copy | VERIFIED | Imported by the route and the form |
| `src/lib/taken-at.ts` | D-06 parse and validate | VERIFIED | Server `parseTakenAt`; client `exifDateToTakenAt` |
| `src/lib/image-sniff.ts` | Magic bytes | VERIFIED | Used by the route |
| `src/lib/thumbnail-regen.ts` + `scripts/regen-thumbnails.ts` | 800px backfill | VERIFIED | Env pre-check, code-only error logs. Applied in production 19/19 with 0 failed (43-13). |
| `src/lib/dashboard-actions.ts` / `collection-actions.ts` | DB-first delete, P2003 to COVER_NOT_IN_COLLECTION | VERIFIED | `collection-actions.ts:218-257` |
| `prepare-image.ts` / `upload-form.tsx` | Browser resize/HEIC/EXIF, per-file states, Retry failed, limits, blob lifecycle | VERIFIED | |
| `prisma/schema.prisma` + migration | FK SetNull + `(uploadedById, createdAt)` index | VERIFIED | Statements pinned by `cover-photo-fk.test.ts`; applied by the owner (43-06) |
| `package.json` / `bun.lock` | `exifr 7.1.3`, `heic-to 1.6.7` committed | VERIFIED | Present in `git show HEAD:package.json`; the owner's uncommitted package.json edits are untouched |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| upload-form.tsx | /api/photos | `fetch` with AbortController, then `classifyResponse` | WIRED |
| upload-form.tsx | prepare-image.ts `prepareFile` | Per-file sequential prepare | WIRED |
| prepare-image.ts | exifr lite / heic-to | Dynamic import (lazy) | WIRED (UAT proves both in the browser) |
| prepare-image.ts takenAt | route `parseTakenAt`, then `photo.takenAt` | FormData field `takenAt` | WIRED (`upload-form.tsx:226`, `route.ts:121,249`) |
| route.ts | `checkUploadLimits(prisma, actor)` | Before the body is processed | WIRED |
| route.ts | `processImage`, then `photo.create`, then compensating `deleteImageFiles` | try/catch | WIRED |
| Photo delete | `Collection.coverPhotoId` | DB FK ON DELETE SET NULL | WIRED (live in production DB per 43-06; UAT step 9) |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| Upload results grid | `photo.thumbnailUrl` | Route 201 JSON, then `/api/images/{id}?size=thumbnail` | Yes (UAT served 800x1067 thumbnails) | FLOWING |
| `Photo.takenAt` | EXIF DateTimeOriginal | exifr on the original File, then the form field, then `parseTakenAt` | Yes (UAT checks 3, 4 and 10 matched the camera time) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Full test suite | `bun run test` | 57 files, 964 tests passed | PASS |
| Lint | `bun run lint` | clean | PASS |
| Typecheck | `bun run typecheck` | clean | PASS |
| exifr lite with the shipped options reads the raw string | Scratch script under bun on a real sharp JPEG | Buffer input: `2024:07:04 09:15:30`. File input: `FileReader is not defined` under Node, so it can only be tested in a browser (UAT covered it) | PASS (Buffer) / browser-only (File) |

### Probe Execution

No probes are declared and no `scripts/*/tests/probe-*.sh` exist. Step skipped.

### UAT Gap Fixes (938a073, 9f5eccd, 4b53f8e)

| Commit | Fix | Correct? | Tested? |
|--------|-----|----------|---------|
| 938a073 | `exifDateOptions()` moves `pick` onto the `exif` block and disables gps/interop/ifd1, keeping `reviveValues:false` | Yes. The real lite build returns the raw string (spot check above). | `exifr-lite-real.test.ts` runs the real build: date read, no-EXIF null, and it pins that the top-level `pick` throws. `prepare-image.test.ts:275-288` asserts the exact options. Limitation: the real test uses a Buffer; the browser passes a File, which needs FileReader. That path is proven only by UAT steps 3, 4 and 10. |
| 9f5eccd | The caption counts `previewEntries` (not moved) instead of `picked` | Yes. Done files are marked `moved` at batch end, so a finished batch returns to the helper line and only failed files are counted. | `upload-form.test.tsx`: the helper line after success, and "1 file selected" after a partial failure |
| 4b53f8e | `onError` on the preview revokes the URL (through the guarded `revokeUrl`) and falls back to the file-name tile | Yes. `revokeUrl` deletes from `liveUrlsRef` first, so later batch-end and unmount cleanups never revoke it again. | `upload-form.test.tsx:144-160`: fallback tile, exactly one revoke, and unmount revokes only the other URL |

### Requirements Coverage

| Requirement | Source Plans | Status | Evidence |
|-------------|-------------|--------|----------|
| UPL-01 | 43-01/02/07/08/09 | SATISFIED | `prepare-image.ts:14-26, 310-368`; `image-sniff.ts:7-49`; `route.ts:97-103, 169-171, 207-209`; `prepare-image.ts:140`; `upload-form.tsx:349` (HEIC still selectable); UAT 3/4/6 |
| UPL-02 | 43-01/02/03 | SATISFIED | `route.ts:206-209`; `images.ts:91-99, 149-190`; `prod-readiness.test.ts:88-98`; `images.test.ts:150-207` |
| UPL-03 | 43-01/02/09 | SATISFIED | `upload-limits.ts:84-121`; `route.ts:174-183`; `upload-constants.ts:12-26`; `upload-form.tsx:239-259`; UAT 8 |
| UPL-04 | 43-01/02/05/08 | SATISFIED | `prepare-image.ts:197-216`; `taken-at.ts:13-32`; `route.ts:249`; `PROJECT.md:110`; `exifr-lite-real.test.ts`; UAT 3/4/10 |
| UPL-05 | 43-03/04/05/06 | SATISFIED | `route.ts:185-276`; `images.ts:179-199`; `dashboard-actions.ts:82-117`; `schema.prisma:41`; migration SQL; 43-06 pg_constraint; UAT 9/11 (114/114 keys gone, 0 rows) |
| UPL-06 | 43-09 | SATISFIED | `upload-form.tsx:86, 95-141, 271-273`; `prepare-image.ts:268-283` (fallback decode URL revoked in `finally`); `upload-form.test.tsx:106-236` |

No orphaned requirements: all six IDs are claimed by plans. REQUIREMENTS.md still shows UPL-01..06 as `[ ]` / Pending (bookkeeping, for the orchestrator).

### Anti-Patterns Found

Scanned the 36 source, script and prisma files changed between 38d3442 and c5625ed.

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (all phase files) | - | TBD/FIXME/XXX/TODO/HACK/placeholder | none found | - |
| `src/lib/dashboard-actions.ts` | 109 | `console.error(..., err)` raw error object | Info | Inconsistent with the IN-06 fix, which replaced raw errors in the route and `images.ts` with `errorSummary`. Vercel logs are private. |
| `src/lib/upload-limits.ts` | 79-83 | Decode-attempt accounting "deferred to AUTHZ-08" | Warning (tracking) | Not recorded in STATE.md or REQUIREMENTS.md. AUTHZ-08's wording ("Better Auth rate limiting uses database storage") covers Better Auth endpoints, not `POST /api/photos`. Per-request cost is capped at about 5.8 MP, so UPL-02 still holds. |
| `CLAUDE.md` (owner file, not touched) | Photo Upload Pipeline | Says thumbnail 400px and `originals/{albumId}` | Info | Doc drift: the code uses 800px and `originals/unassigned`. CLAUDE.md is owner-modified and out of bounds here; Phase 49 handles the docs sync. |

### Human Verification Required

None outstanding. The manual-only items in 43-VALIDATION.md (real 12 MB JPEG and HEIC, platform 413, live FK, iPhone upload, cleanup) were all run in 43-HUMAN-UAT.md on heads 29cf18d, 9f5eccd and 4b53f8e, which include the review fixes, with owner verdict "passed". Production backfill: 43-13.

Advisory only, not part of any success criterion:
- **WR-03 Safari-native HEIC path** (`prepare-image.ts:250-258`): native decode succeeding in desktop Safari is unit-tested with mocks only. UAT step 4 used Chrome (converter path), and step 10 used iPhone Safari, where iOS usually hands over a JPEG. If native decode fails, the code falls back to the converter, so the risk is low.
- **WR-01 unmount mid-batch**: unit-tested (4 tests) but not exercised in UAT.

### Gaps Summary

No blocking gaps. All 5 roadmap success criteria and all 6 requirements are backed by code, tests, the migration applied in production, and owner-approved UAT. The three UAT fixes are correct and have regression tests. 938a073 has a real-library test, which is the important one because the original bug hid behind mocks.

Residual, accepted risks (not gaps):
1. **Two-system atomicity limit (SC5 wording).** If the R2 delete fails after the DB row is committed (`dashboard-actions.ts:102-112`), or the compensating delete fails after a failed create (`route.ts:261-274`), the R2 objects remain. They are logged with ids and keys, unreachable (the image route 404s without a DB row), and there is no reconciliation job. This follows the CONTEXT decision ("commit the DB delete, then delete from R2 best-effort with logging") and is the only feasible ordering without an outbox. DB rows are never left dangling.
2. **Untracked deferrals.** These deferrals exist only in REVIEW.md or code comments and are not tracked in the STATE.md Deferred Items:
   - WR-04: decode-attempt accounting.
   - IN-03: the redundant `Photo_uploadedById_idx` index.
   - IN-09: the full-resolution client decode.
   - The 1-year immutable cache on old 400px thumbnails (43-13).

   Recommend adding them so Phase 44 and 47 pick them up. For WR-04, an explicit `/api/photos` attempt-limit item is needed, since AUTHZ-08 as written does not cover it.

Verifier note: the exifr File-input spot check created a temp script `./.verify-exifr-tmp.mjs` at the repo root (bun module resolution needed it there) and deleted it immediately. No other files were changed.

---

_Verified: 2026-12-11T19:05:00Z_
_Verifier: Claude (gsd-verifier)_
