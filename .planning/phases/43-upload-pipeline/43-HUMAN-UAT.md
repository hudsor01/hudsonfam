---
phase: 43-upload-pipeline
plan: 11
type: human-uat
date: 2026-12-11
pr: 31
preview: https://hudsonfam-git-phase-43-upload-pipeline-hudson-dev.vercel.app
heads_tested: [29cf18d, 9f5eccd, 4b53f8e]
---

# Phase 43 HUMAN-UAT: preview deployment of PR #31

Claude drove the owner's Chrome. The owner signed in, ran the iPhone upload and confirmed the capture times. Previews share production Neon and R2, so everything was created and deleted through the app. Database checks were SELECTs, except the single step-9 cover UPDATE, which the owner asked Claude to run. R2 checks were HeadObject only.

## Results

| # | Step | Expected | Observed | Pass |
|---|------|----------|----------|------|
| 1 | Owner signs in on the preview | /dashboard | /dashboard reached (Google sign-in by owner) | ✅ |
| 2 | Create album `UAT – delete me`, open Upload with it selected | Album created via app | Created (`cmxj894o1000002qri5bfm7o6`), toast "Collection created" | ✅ |
| 3 | 12 MB JPEG (4032x3024, EXIF Orientation 6, DateTimeOriginal 2024:07:04 09:15:30) | Preparing → Uploading → Uploaded; 1800x2400; takenAt 2024-07-04 09:15:30; thumbnail 800 wide | **Run 1 (29cf18d): FAIL.** 1800x2400 and sizes correct, but takenAt NULL. Fixed in 938a073 (see Gaps found). **Run 2 (9f5eccd): PASS.** Photo `d892aae0-…`: 1800x2400, takenAt 2024-07-04 09:15:30. Served sizes: thumbnail 800x1067, medium 1200x1600, original 1800x2400 | ✅ (after fix) |
| 4 | Real iPhone HEIC picked in desktop Chrome | "Loading converter..." / "Converting" captions, success, upright, takenAt = camera time | Captions "Loading converter..." → "Converting" → "Uploading" → "1 photo uploaded successfully." Photo `69faabe0-…`: 4032x3024 → 2400x1800, upright. takenAt 2019-06-08 14:41:20 = file's EXIF DateTimeOriginal `2019:06:08 14:41:20` (read from the file; Preview's inspector shortcut didn't open) | ✅ |
| 5 | `uat-renamed.jpg` + one valid fixture in one batch | Renamed fails with the unreadable copy; the other uploads | "uat-renamed.jpg: Couldn't read this file. It may be damaged or not a supported photo."; valid file uploaded; "Retry failed" shown. Cosmetic: broken-image icon in the renamed file's tile, fixed in 4b53f8e and re-checked on the preview (file-name tile) | ✅ |
| 6 | Direct POSTs from the preview tab | HEIC header → 400 JSON; text as image/jpeg → 400 JSON; 5 MB → 413; no rows | HEIC header (image/heic) → 400 JSON unreadable copy; text typed image/jpeg → 400 JSON unreadable copy; 5 MB random → 413 with the **platform's non-JSON** body (the form maps it to the size copy). No Photo rows created | ✅ |
| 7 | 2nd `/api/photos` call forced to reject, then Retry failed | One success, one "Network error. Check your connection and retry."; retry succeeds; count accumulates | Exactly that; after retry: "2 photos uploaded successfully." | ✅ |
| 8 | 31 fixtures in one selection | Pause caption after 30 in a minute, auto-resume about 60 s later, 31 uploaded, no failures | 30 uploaded by 47 s, "Pausing a minute (30 uploads per minute max)..." from 47 s to 107 s (60 s), auto-resumed, "31 photos uploaded successfully." at 110 s, no failures. Daily limit: unit-tested, not exercised live (needs 300 member uploads) | ✅ |
| 9 | Cover FK: set the UAT album cover to a UAT photo, delete that photo in the app | `coverPhotoId` → NULL | Cover set to `e7b6a1a4-…` (1 row; run by Claude at the owner's request); photo deleted via Photo actions → Delete → confirm; SELECT: coverPhotoId NULL, Photo 0, CollectionPhoto 0 | ✅ |
| 10 | Owner iPhone, Safari: upload a portrait phone photo | Long edge ≤ 2400, takenAt = capture time, upright | Photo `38cde236-…`: 1800x2400, in the UAT album, thumbnail 800x1067 upright on desktop, takenAt 2017-11-30 18:56:11; owner confirmed it matches the Photos app. Vercel protection did not block the phone | ✅ |
| 11 | Cleanup (D-07) | 0 rows, album gone, every R2 key NotFound, control 200 | 37 photos deleted through the app's Delete flow (plus the step-9 one); album deleted via Delete Collection. SELECT: 0 of 38 UAT photo ids, 0 CollectionPhoto, 0 `UAT – delete me`, 0 photos created since the run began, library back to 19. R2 HeadObject: control `derived/a7421376-…-thumbnail.webp` → 200; 114 of 114 UAT keys (original, medium, thumbnail × 38) → 404 | ✅ |
| 12 | Owner reviews this file | Verdict | Owner replied "passed" | ✅ |

"Upload failed" was never observed in any step.

## Gaps found and fixed during UAT

1. **takenAt always null (UPL-04 blocker), fixed in 938a073.**
   - Cause: exifr's lite build throws `undefined is not iterable` on the top-level `pick` option. `readTakenAt` caught the error and returned null, so every upload lost its date.
   - Why tests missed it: the component tests mock exifr.
   - Fix: pick the tag on the `exif` block (`exif: { pick: ["DateTimeOriginal"] }`).
   - New test: `src/__tests__/lib/exifr-lite-real.test.ts` runs the real lite build on a real JPEG and pins the `pick` bug.
2. **Stale "1 file selected" after a finished batch (cosmetic), fixed in 9f5eccd.** The caption now counts only files still in the picker.
3. **Broken-image icon for an undecodable file's preview (cosmetic), fixed in 4b53f8e.** On image error, the blob URL is released and the tile shows the file-name tile, as HEIC files do.

After the fixes: `bun run test` 57 files / 964 tests pass, `bun run lint` clean, `bun run typecheck` clean, and PR #31 CI and Vercel checks pass on 4b53f8e.

## Notes

- Originals are stored at `originals/unassigned/<id>.webp` even when an album is chosen. This is the existing library-level design (a photo can belong to several albums), not a regression. CLAUDE.md's `originals/{albumId}/…` pipeline note predates it.
- Test files were synthetic (noise and solid colours). The two real photos (owner's HEIC and iPhone upload) were deleted in cleanup.

Owner verdict: "passed" (2026-12-11)
