---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 12
subsystem: alt-text
tags: [alt-text, dialog, tanstack-form, dashboard, a11y, tdd]
requires: [49-03, 49-07, 49-09]
provides:
  - AltTextReview (badge button + review dialog) in src/app/(dashboard)/dashboard/photos/alt-text-review.tsx
affects: [49-13]
key-files:
  created:
    - src/app/(dashboard)/dashboard/photos/alt-text-review.tsx
    - src/__tests__/components/alt-text-review.test.tsx
key-decisions:
  - "After a successful save the badge is hidden locally (saved flag) while the dialog stays mounted until it closes, so the focus fallback (photo actions trigger, then filter nav) is deterministic and does not depend on the refresh landing first"
  - "The missing badge applies the destructive Badge recipe classes directly to the button (Badge is a span with no asChild); the review and queued badges use the UI-SPEC explicit classes"
  - "Reject uses form.setFieldValue (form.reset(values) did not clear the rendered values in the test)"
  - "Submit attempts are read through useStore(form.store) so a failed submit re-renders the fields and shows their errors"
  - "Accept is disabled only while pending, so an empty submit shows Alt text is required rather than a dead button"
requirements-completed: []
completed: 2026-12-18
---

# Phase 49 Plan 12: Alt-text review badge and dialog Summary

Client review UI: one badge button per card needing attention and a shadcn Dialog with TanStack Form (alt text required, 300 max; caption optional, 200 max) wired to reviewAltText and retryAltText, with all copy from ALT_COPY.

## Tasks

| Task | Commit | Notes |
|------|--------|-------|
| 1 RED | 330ada8 | test file alone; RED run failed on the unresolved component import (0 tests ran); lint clean |
| 2 GREEN | 5f81fa9 | component; 32 tests green across alt-text-review, forms-guard, no-raw-colors, no-constant-copies |

## Gates

- lint --max-warnings=0: exit 0
- typecheck: exit 0
- full test: 126 files, 2069 tests, all passed (plan adds 1 file, 21 tests)

## Deviations from Plan

**1. [Rule 1 - Bug] Reject did not clear the fields via form.reset** - replaced with two setFieldValue calls (commit 5f81fa9).

**2. [Rule 1 - Bug] Validation messages not shown after a failed submit** - the field render read form.state.submissionAttempts non-reactively; now subscribed with useStore (commit 5f81fa9).

**3. RED commit test fix before commit:** first lint of the test flagged the next/image mock (unused vars, missing alt); simplified the mock before the RED commit.

## Notes

- Requirement QUAL-09 not marked complete: later plans (49-13 onward) still cover it.
- Retry toast (ALT_COPY.retryToast) is not used; the queued status region is the confirmation per UI-SPEC.
- The router.refresh call follows the close; if refresh removes the card before Radix finishes closing, the focus fallback may not run (accepted; the local saved flag covers the in-component path).

## Known Stubs

None.

## Threat Flags

None. T-49-45 is deferred to 49-13 (placement for editors only); T-49-47 depends on 49-10 (done).

## Self-Check: PASSED
