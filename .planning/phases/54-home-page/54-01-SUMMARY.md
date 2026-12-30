---
phase: 54-home-page
plan: 01
subsystem: home, photos
tags: [home]
requires: [53-01]
provides:
  - getNewest()
  - FamilyLinks, Memories preview
key-decisions:
  - "Newest means the latest ones, whatever their age, so the section doesn't come and go"
  - "Featured photos are not repeated under Newest"
  - "A shared photo counts from the day it was approved"
  - "A long memory shows its first lines and links to the page that has them all"
requirements-completed: [HOME-04, HOME-05]
completed: 2026-12-30
---

# Phase 54 Plan 01: Home page Summary

Both requirements are built. No database change.

## Checked

- Types, lint, 2,650 tests, build, `bun audit`.
- Local copy at 375, 768 and 1440 px in Chromium and 390 px in WebKit: no sideways scroll, axe finds nothing, every link and the photo viewer work.
- Something waiting was not on the home page. It appeared after approval, and a memory taken down was gone from it at once.

## Not checked

- The empty page in a browser; tests cover it.
- A real iPhone and a screen reader.
