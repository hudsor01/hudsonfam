---
phase: 43-upload-pipeline
plan: 11
status: complete
---

# 43-11 SUMMARY: PR and preview HUMAN-UAT

## Task 1: preflight, PR, CI, preview, fixtures

- **Preflight on phase/43-upload-pipeline:** `bun run lint`, `bun run typecheck`, `bun run test` (56 files, 960 tests) and `npx prisma validate` all pass. Only the owner's three files are modified in the working tree.
- **Diff hygiene vs origin/main:** no `.gitignore`, `CLAUDE.md`, `AGENTS.md` or `.env*` files. The `package.json` diff is only `"exifr": "7.1.3"` and `"heic-to": "1.6.7"`.
- **Phase ref:** `phase/43-upload-pipeline` pushed as a new ref.
- **PR:** #31 (https://github.com/hudsor01/hudsonfam/pull/31), base main, head 29cf18df0adaa29fdaa0493b8e72bad42dd37ade.
  - The PR body passes the email and endpoint grep (0 hits).
- **Checks:** all green.
  - CI "lint · typecheck · test": run 48828705885.
  - Vercel: success.
- **Preview:**
  - Branch alias: https://hudsonfam-git-phase-43-upload-pipeline-hudson-dev.vercel.app
  - Commit deployment: https://hudsonfam-14wfk31vm-hudson-dev.vercel.app (deployment 8477282681)
- **Fixtures** (synthetic, in the scratchpad):
  - `uat-12mb.jpg`: 4032x3024, 16,352,378 bytes, EXIF Orientation 6, DateTimeOriginal `2024:07:04 09:15:30` (both confirmed with exifr).
  - `uat-renamed.jpg`: a text file renamed to .jpg.
  - `uat-burst-01..31.jpg`: 400x300, 5.4 KB max.

## Task 2: preview HUMAN-UAT

Owner verdict: "passed". All 12 steps are recorded in 43-HUMAN-UAT.md.

UAT found three gaps, fixed on the phase branch and pushed to PR #31:
- **938a073 (UPL-04 blocker):** exifr lite threw on the top-level `pick`, so takenAt was always null. Fixed, with a regression test against the real library.
- **9f5eccd (cosmetic):** "N files selected" counts only files still in the picker.
- **4b53f8e (cosmetic):** an undecodable preview falls back to the file-name tile.

Final head is 4b53f8ec4e593863631a9a5a73d8aa836a3be256. Its checks:
- CI (lint, typecheck, test): pass.
- Vercel: pass.
- Locally: 57 files, 964 tests.

Cleanup:
- **Database:** 0 UAT rows remain; the library is back to 19 photos.
- **R2:** HeadObject returned 404 for all 114 UAT keys. The control thumbnail returned 200.

Merge is not part of this plan. It waits for the owner's go in 43-12.
