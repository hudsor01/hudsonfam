---
phase: 51-in-memory-gallery-and-audit-fixes
plan: 01
subsystem: public-site
tags: [memorial, link-previews, contrast, recipes, alt-text]
requires: []
provides:
  - sharePreview() for every public page
  - toSteps() recipe steps
  - gold text token
  - One-by-one photo description review
key-decisions:
  - "Faint text changes token, not the token's value: the tree's lines and the placeholder pictures use --text-dim"
  - "A step starts at a capital letter, so 'No. 2 can', 'Servings, 6.' and '18 sandwiches.' stay with their sentence"
  - "Recipes that already list several steps are left as they are"
requirements-completed: [MEM-01, MEM-04, FIX-01, FIX-02, FIX-04, FIX-05, FIX-06]
completed: 2026-12-30
---

# Phase 51 Plan 01: In Memory gallery and audit fixes Summary

All eight requirements are built. FIX-03 stays open until the owner has gone through the 19 live descriptions.

## Checked

- Types, lint, 2,550 tests, build, `bun audit`.
- Local copy with test photos, 14 pages at phone and desktop size: no sideways scroll, and axe finds none of the faint gold or grey text. Two contrast findings remain and are the terracotta theme colour, which stays by owner decision: the recipe category badge (3.76:1) and the scripture reference (4.25:1).
- Phone recipe list: 2.3 screens (about 80 before), 1,000 recipe links in the page, chapter link opens its chapter, in Chromium and WebKit.
- Viewer order, keyboard and focus; the link to the tree and back; the one-by-one review with save, correct and skip; recipe print.

## Found and fixed on the way

- The buttons on the dashboard Photos page did not wrap, so on a phone the page was wider than the screen and the review dialog was cut off.
- The sign-in link on the invite refusal page only differed from its text by colour; it is underlined now.

## Not checked

- A real iPhone, a screen reader, and a preview in a real messaging app (needs the live site).
