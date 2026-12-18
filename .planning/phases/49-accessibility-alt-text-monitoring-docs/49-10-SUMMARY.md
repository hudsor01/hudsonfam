---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 10
subsystem: public-photos
tags: [public, lightbox, radix-dialog, alt-text, a11y, memorial]
requires: ["49-02", "49-03"]
provides:
  - PublicPhoto = { id, alt } and toPublicPhoto
  - Radix dialog lightbox (UI-SPEC Surface 3)
  - memorial reader without Photo.caption (D-19)
affects: [public pages, dashboard featured preview]
key-files:
  modified:
    - src/lib/public-photo.ts
    - src/lib/photo-queries.ts
    - src/components/public/lightbox.tsx
    - src/components/public/album-photo-grid.tsx
    - src/components/public/photo-grid-preview.tsx
    - src/app/(public)/richard-hudson-sr/page.tsx
    - src/app/(dashboard)/dashboard/photos/featured/page.tsx
  created:
    - src/__tests__/components/lightbox.test.tsx
metrics:
  tasks: 3
  completed: 2026-12-18
---

# Phase 49 Plan 10: Public alt, accessible lightbox, memorial captions Summary

Public photo shapes now carry `{ id, alt }` from `Photo.altText` only, the lightbox is a controlled Radix dialog with focus return to the opening thumbnail, and the memorial no longer reads `Photo.caption` (OG and twitter alt come from alt text).

## Commits

- 8145bc8 feat(49-10): public photos carry alt from altText only (QUAL-09, D-05)
- 5b394f7 feat(49-10): accessible Radix lightbox; public images use reviewed or suggested alt (QUAL-06, QUAL-09)
- e6d8968 fix(49-10): memorial shows only memorial captions; OG alt from alt text (D-19, T-49-47)

## RED proofs

- 49-10-red1: 5 failed (reader select/map assertions and toPublicPhoto), 27 passed.
- 49-10-red2: lightbox suite 7 failed plus 1 grid test failed (after dropping user-event, see deviations).
- 49-10-red3: 3 failed (memorial reader, OG/twitter alt, fallback alt), 31 passed.

Logs are under the session scratchpad (`49-10-red*.log`).

## Gate counts

P-GATE after each task: lint 0 warnings, typecheck clean, full suite green. Final: 123 files / 2029 tests (was 122 / 2021).

## Decisions

- Lightbox is controlled by the grid (`open`, `index`, `onIndexChange`, `onCloseAutoFocus`); the grid stores the opener element and refocuses it on close.
- Touch swipe navigation kept (moved onto DialogContent).
- Tests use `fireEvent` and `waitFor`; Tab trapping is asserted by firing Tab/Shift+Tab keydown on the first/last control (Radix FocusScope handles wrap).

## Deviations from Plan

**1. [Rule 3 - Blocking] Dashboard featured preview type error.** Changing `PublicPhoto` to `{ id, alt }` broke `src/app/(dashboard)/dashboard/photos/featured/page.tsx` (it feeds `PhotoGridPreview` `{ id }` objects). It now maps `cp.photo` through `toPublicPhoto` (data already loaded via `include: { photo: true }`), so the preview mirrors the homepage. Included in commit 8145bc8.

**2. [Rule 3 - Blocking] `@testing-library/user-event` is not installed.** Adding it would violate I-1 (no installs outside named tasks), so lightbox tests use `fireEvent`/`waitFor` instead of `userEvent`. Same behaviours covered.

**3. [Rule 1 - Bug] Over-broad replace.** A blanket select replace in Task 1 also added `altText` to the `getPublicAlbumCards` cover select (out of scope; cards need only ids). Reverted in a follow-up commit so `altText: true` count is 4 as planned.

**4. Optional live SELECT count of photo captions skipped.** The planning-time fact stands: 0 photos had a caption on 2026-12-18, so dropping the fallback changes nothing visible.

## Requirements

QUAL-06 and QUAL-09 are NOT marked complete: later plans (49-11, 12, 13, 16 to 19, 21 to 23) still list them. No change to REQUIREMENTS.md.

## Threat flags

None. T-49-36, T-49-38, T-49-47 mitigated (readers select `{ id, altText }`; memorial never selects `Photo.caption`).

## Self-Check: PASSED

Commits 8145bc8, 5b394f7, e6d8968 exist; lightbox.test.tsx exists; acceptance greps match (altText: true = 4).
