---
phase: 55-inviting-relatives
plan: 01
subsystem: photos, dashboard, auth
tags: [invites, approval]
requires: [53-01, 54-01]
provides:
  - WAITING_PHOTO, canPublish, canWriteDetails
  - approvePhotos()
  - RelativeHome, MyPhotos, PhotosCard
key-decisions:
  - "Waiting is `published: false` and not in the Trash, so no database change is needed"
  - "The owner approves the words on the screen: a sender's later edit is refused, not published"
  - "Members no longer create or change albums or public photo descriptions, because those are public at once"
  - "An admin's photos wait too, and an admin can't see or publish other people's waiting photos"
  - "Declining moves a photo to the photo Trash for 30 days; the sender is not told"
  - "Newest orders by the day a relative sent the photo, not the day it was approved"
requirements-completed: [INVITE-01, INVITE-02, INVITE-03, INVITE-04]
completed: 2026-12-30
---

# Phase 55 Plan 01: Inviting relatives Summary

All four requirements are built. No database change.

## Checked

- Types, lint, 2,668 tests, build, `bun audit`.
- Local copy, as a new member at 375 px: invite link, sign-up, confirmation link, welcome page, two photos sent, details added. Then as the owner at 390 px: notice, review, correct, approve into an album, decline, approve all. axe finds nothing and there is no sideways scroll.
- Privacy: a waiting photo answers 401 to visitors and 404 to other relatives and admins, and is on no public page or in the sitemap. A member or admin asking for "published" still waits, and asking for an album is refused.
- The relative's pages also in WebKit with an iPhone profile, and at 768 and 1440 px.

## Not checked

- The real invite and confirmation emails: the local copy can't send, so the confirmation link was made by hand.
- Google sign-up, a real iPhone and a screen reader.
