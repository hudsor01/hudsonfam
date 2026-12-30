---
phase: 52-photo-stories
plan: 01
subsystem: photos, family-tree
tags: [photos, family-tree, migration]
requires: [51-01]
provides:
  - Photo.storyCaption, storyDate, storyPlace and PhotoPerson
  - savePhotoDetails() and the Photo details window
  - PublicPhoto.story, getPhotosByPerson()
key-decisions:
  - "New columns instead of Photo.caption and takenAt: members can type a caption on upload that was promised to stay in the dashboard, and an exact camera time can't say 'about 1985'"
  - "PhotoPerson.personId has no foreign key: when a person is deleted the photo keeps the name without a link, and undoing the deletion brings the link back"
  - "Only the owner can write details, because everything in them is public at once"
  - "The caption left the photo description review, so there is one place to write it. An earlier caption or the suggested one is offered in Photo details, never filled in"
  - "The camera's date fills an empty date in the form; nothing is shown to visitors until the owner saves"
requirements-completed: [STORY-01, STORY-02, STORY-03, STORY-04, STORY-05, STORY-06]
completed: 2026-12-30
---

# Phase 52 Plan 01: Photo stories Summary

All six requirements are built. The migration has only run on a local database.

## Checked

- Types, lint, 2,577 tests, build, `bun audit`.
- The migration on a fresh local database: no difference from the Prisma schema afterwards.
- Local copy with test photos: the viewer at phone, sideways phone and desktop size in Chromium and WebKit; writing details and the tree entry in Chromium. axe finds nothing new.
- A person in a photo: renamed, rename undone, deleted, photo edited while they were gone, someone else added with the same name, deletion undone. The photo showed the right name and link each time.

## Found and fixed on the way

- After saving details, the keyboard focus was lost; it returns to the photo's button.

## Not checked

- The live site and the Vercel preview: both use the live database, which does not have the new columns yet.
- A real iPhone and a screen reader.
