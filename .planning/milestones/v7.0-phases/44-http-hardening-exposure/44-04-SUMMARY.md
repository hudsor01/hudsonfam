---
phase: 44-http-hardening-exposure
plan: 04
subsystem: public-assets
tags: [recipes, exif, public-assets, owner-gate, SEC-06]
requires: [44-03]
provides: ["raw recipe photos no longer served from public/", "EXIF guard test over public/"]
affects: []
key-files:
  created:
    - src/__tests__/lib/public-exif.test.ts
  modified:
    - content/recipes/README.md
    - scripts/round-trip-verify.ts
  removed:
    - public/images/recipes/_inbox/ (19 JPEGs + .gitkeep, untracked)
key-decisions:
  - "D-07: files moved, git history not rewritten"
  - "D-08: owner added /recipes-inbox/ to .gitignore; Claude never touched .gitignore"
  - "D-09: full exifr build guard with in-test positive control"
metrics:
  tasks: 3
  files_changed: 22
requirements: [SEC-06]
---

# Phase 44 Plan 04: Recipe inbox out of public/ + EXIF guard — Summary

The 19 raw recipe photos moved from `public/images/recipes/_inbox/` to the gitignored `recipes-inbox/` and were untracked from git. The README and round-trip script now point at the new locations. A Vitest guard fails if any image under `public/` carries EXIF, GPS, device, timestamp, software or lens metadata.

## Task 1: Owner gitignore (checkpoint, owner-completed)

Owner gitignore: "added"
- Before the owner acted: `git check-ignore -q recipes-inbox/probe.jpeg` exited 1.
- After the owner acted: the same check exited 0 (verified by the orchestrator, and again by the executor before moving files).

## Task 2: Move inbox, repoint docs and script (commit 39671eb)

- `mv` of 19 JPEGs to `recipes-inbox/` (still on disk, ignored, none deleted). `git rm` of `.gitkeep` and `git rm --cached` of the 19 JPEGs by exact path. The empty `_inbox` directory is gone.
- README: step 1 and the "Source photos" section now reference `recipes-inbox/`. It adds the no-EXIF rule. Because `scripts/optimize-scan.ts` re-encodes through sharp without `withMetadata`, the README also says re-encoding strips it. The `optimize:scan` mention was corrected to `bun scripts/optimize-scan.ts`.
- `scripts/round-trip-verify.ts`: sample is now `_pages/p23-fruit-beverages.jpeg`, with an `existsSync` guard that exits 1 before any R2 call. The script was not run.
- The commit holds 22 paths and no `.gitignore`. `grep -rn _inbox scripts content src` returns nothing.

## Task 3: EXIF guard (commit 7c32e06)

`src/__tests__/lib/public-exif.test.ts` has 3 tests, all passing:
1. No image under `public/` carries a forbidden key (at least 4 files walked).
2. `public/images/recipes/_inbox` does not exist.
3. Positive control: a sharp-built JPEG with Make/Model is flagged by the same detector.

## Verification

- Full suite: 60 files, 983 tests passed. tsc and eslint (src and scripts) exit 0.

## Deviations from Plan

**1. [Rule 3 - Blocking] Dropped `ifd0: true` from the exifr options**
- **Found during:** Task 3 typecheck
- **Issue:** exifr's types reject `ifd0: true` as a boolean (it expects a FormatOptions object), failing tsc.
- **Fix:** Removed the key. `tiff: true` already enables IFD0 parsing, and the positive control flags Make and Model.
- **Commit:** 7c32e06

No permission denials. No `.gitignore`, `package.json` or `CLAUDE.md` changes were staged.

## Known Stubs

None.

## Self-Check: PASSED

Commits 39671eb and 7c32e06 exist. The test file and SUMMARY exist.
