---
phase: 53-sharing-and-owner-approval
plan: 01
subsystem: sharing, photos, dashboard, email
tags: [sharing, approval, migration, cron]
requires: [52-01]
provides:
  - SharedItem, SharedPhoto, Photo.sharedBy
  - POST /api/share and /api/share/photo
  - approveShared(), removeShared(), restoreShared(), eraseShared()
  - getPublicMemories(about)
key-decisions:
  - "Waiting photos live in their own table, not as unpublished Photo rows: every existing page, list and count stays right without a new filter, and a photo needs no account until the owner approves it (then it is filed under the owner)"
  - "Approving keeps the photo's id, so no file moves"
  - "The sender's browser makes the item's id; for an hour, sending again corrects the same item instead of making a second one"
  - "A memory about the family, not about him, shows on the Photos page"
  - "Putting something back from the Trash makes it wait again, so nothing returns to the site unseen"
  - "A separate cron for the email, so a cleanup problem can't stop it"
requirements-completed: [SHARE-01, SHARE-02, SHARE-03, SHARE-04, SHARE-05, REVIEW-01, REVIEW-02, REVIEW-03, REVIEW-04, REVIEW-05, MEM-02, MEM-03]
completed: 2026-12-30
---

# Phase 53 Plan 01: Sharing and owner approval Summary

All twelve requirements are built. The migration has only run on a local database.

## Limits

| | One sender a day | Whole site a day |
|---|---|---|
| Sends | 30 | 150 |
| Photos | 60 | 300 |

20 photos in one send, and 600 photos kept at once while they wait or sit in the Trash.

## Checked

- Types, lint, 2,646 tests, build, `bun audit`.
- The migration on a fresh local database: no difference from the Prisma schema afterwards.
- Local copy, phone and desktop: sending in Chromium and WebKit with an iPhone HEIC photo, a lost connection and a file that isn't a photo; approving, editing, declining, taking down, putting back and erasing in Chromium. axe finds nothing on the new pages.
- A waiting photo's address answers 404 to a visitor and to a signed-in member, at every size.
- An approved item was on the In Memory page about 0.4 seconds later, four times out of four.
- 45 sends at once: 30 taken, 15 refused, and a signed-in upload still worked. 25 photos at once to one item: 20 kept.
- The cleanup kept an item 29 days in the Trash and erased one of 31 days, files included.

## Found and fixed on the way

- The menu bar wrapped onto two lines at 768 px with the new link. "Home" is left out there; the site name beside it leads home.
- From the security review of the first commit: a photo that arrived while the owner had the item open was approved unseen (approval now covers only the photos that were shown); a very long text kept the server busy for half a second (now 1 ms); a request without a stated size got past the 64 KB limit (now counted as it arrives).

## Not checked

- The daily email itself: only that the right message is built, and that nothing is sent when nothing waits.
- The live site and the Vercel preview: both use the live database, which does not have the new tables yet.
- A real iPhone and a screen reader.
