---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 07
subsystem: auth-forms
tags: [forms, tanstack-form, a11y, auth, guard]
requires: [49-04]
provides:
  - Signup and reset on useZodForm with visible labels for every input
  - Members ban-reason and invite-email labels
  - forms-guard.test.ts (project-wide QUAL-05 guard)
affects: []
key-files:
  created:
    - src/__tests__/components/signup-form.test.tsx
    - src/__tests__/lib/forms-guard.test.ts
  modified:
    - src/app/(auth)/signup/signup-form.tsx
    - src/app/(auth)/reset/page.tsx
    - src/app/(auth)/auth-alert.tsx
    - src/app/(dashboard)/dashboard/members/member-actions.tsx
    - src/app/(dashboard)/dashboard/members/invite-form.tsx
    - src/__tests__/components/reset-page.test.tsx
    - src/__tests__/components/member-actions.test.tsx
  deleted:
    - src/app/(auth)/field-validation.ts
key-decisions:
  - "Server-reported password errors live in a serverPasswordError state, cleared on password change, shown when there is no client error"
  - "Signup keeps a googleLoading state only for the Google button; the submit button derives from isSubmitting"
  - "Guard test builds the banned library name from two string parts so its own file passes its scan"
requirements-completed: [QUAL-05]
duration: ~12 min
completed: 2026-12-18
---

# Phase 49 Plan 07: Signup, reset and the forms guard Summary

Signup and reset now run on `useZodForm` with `signupFormSchema` and `resetFormSchema`, every auth input has a `Label htmlFor`, the hand-rolled `field-validation.ts` and `FieldError` are deleted, and `forms-guard.test.ts` fails if any form skips `useZodForm`, any raw `<input>` appears outside `components/ui` (except the upload file picker), or the banned form library returns.

## Tasks

| Task | Commit | Notes |
|------|--------|-------|
| 1 | ebfb84f | signup migrated; RED `49-07-red1` (9 of 10 new tests failed on missing labels); 73 green across signup-form, signup-actions, auth-errors |
| 2 | 7c39a15 | reset migrated, field-validation.ts and FieldError removed; RED `49-07-red2` (2 failed); 100 green across six auth test files |
| 3 | ec3c78a | ban reason and invite labels, forms guard; RED `49-07-red3` (3 failed: guard flagged member-actions, two label tests); 23 green |

## Verification (P-GATE)

- lint `--max-warnings=0`: exit 0
- typecheck: exit 0
- test: 119 files, 1946 tests passed

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Test update, I-7] reset-page short-password test rewritten**
- The old test was synchronous and asserted the `password-error` id. New id is `reset-password-error` and validation is async. Rewritten after the new label and server-error tests were shown RED. The "clears on change" step now types a valid password, because an under-length value keeps its onChange error (new behaviour).

**2. Signup tests live partly in auth-errors.test.tsx**
- Existing signup tests there still pass unchanged (placeholders retained); the new signup-form.test.tsx adds label, order and server-error coverage as the plan specifies.

No FieldError-only test existed in auth-alert.test.tsx, so none was removed.

## Requirements

QUAL-05 is complete (every form uses TanStack Form; guard in place). QUAL-06 is not marked complete here; it continues in 49-10.

## Known Stubs

None.

## Threat Flags

None. Invite claim still runs before both sign-up paths (order asserted); only fixed copy renders (raw message absence asserted).

## Self-Check: PASSED

Commits ebfb84f, 7c39a15, ec3c78a exist; created files present; field-validation.ts absent.
