---
status: partial
phase: 49-accessibility-alt-text-monitoring-docs
source: [49-VERIFICATION.md]
started: 2026-12-19T18:48:17Z
updated: 2026-12-19T18:48:17Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Keyboard and screen-reader pass of the album lightbox (VoiceOver + Safari, and Chrome): open a thumbnail, Tab around, ArrowLeft/ArrowRight, Escape, backdrop click
expected: Announced as dialog 'Photo viewer' with its description; focus starts on Close and stays inside; the counter is announced; Previous and Next at the ends are announced as dimmed and keep focus; Escape and a backdrop click close and focus returns to the opening thumbnail, whose name reads 'Photo i of n: <alt text>'
result: [pending]

### 2. Photos dashboard on a real touch device (phone or iPad) and with keyboard only on desktop
expected: Actions menu, picker Add, sortable drag handle and remove controls are visible without hover on touch and appear on Tab focus on desktop; focus rings are visible
result: [pending]

### 3. Alt-text review dialog end to end on the preview or production after the close-out PR merges: Accept, edit then Save changes, Reject, Use suggestion, Try again, Edit alt text on a reviewed photo, Queue missing
expected: Accept stores the shown text; Reject empties alt text and keeps an owner-written caption (CR-B01); Try again shows the queued notice; reviewed photos show 'Edit alt text' with only Cancel and Save; public page alt changes immediately after a review; Queue missing toasts the count
result: [pending]

### 4. Read the 19 backfilled alt texts and caption suggestions in /dashboard/photos
expected: Each is a meaningful, accurate description of the photo with no names or relationship words
result: [pending]

### 5. Visual check of toasts (success, error, default) and of the new input-border edge on auth and dashboard forms
expected: Light theme toasts on the popover surface with warm shadow; input edges clearly visible; nothing looks off-brand
result: [pending]

### 6. After the close-out PR merges, watch ~/Library/Logs/hudsonfam-alt-worker/worker.log across two scheduled runs
expected: One 'alt-worker-run: updated 0547b8d -> <merge>' line, then idle runs add nothing (the --quiet fix)
result: [pending]

### 7. Logic review of WR-A01 (altCandidateWhere vs isCandidate) and WR-A02 (infrastructure-failure batch stop) in src/lib/alt-text-worker.ts
expected: Cooled-down failures cannot starve queued photos; a dead vision server does not consume queued Try again requests
result: [pending]

## Summary

total: 7
passed: 0
issues: 0
pending: 7
skipped: 0
blocked: 0

## Gaps
