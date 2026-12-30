---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 04
subsystem: auth-forms
tags: [forms, tanstack-form, zod, a11y, auth]
requires: []
provides:
  - PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH, EMAIL_PATTERN, loginFormSchema, signupFormSchema, forgotFormSchema, resetFormSchema (src/lib/schemas.ts)
  - Login and forgot-password on useZodForm with visible labels
  - Success AuthAlert text clears AA (foreground text, success-colored icon)
affects: [49-05, 49-07]
key-files:
  modified:
    - src/lib/schemas.ts
    - src/__tests__/lib/schemas.test.ts
    - src/app/(auth)/field-validation.ts
    - src/app/(auth)/login/page.tsx
    - src/__tests__/components/login-page.test.tsx
    - src/__tests__/components/auth-errors.test.tsx
    - src/app/(auth)/forgot/page.tsx
    - src/__tests__/components/forgot-page.test.tsx
    - src/app/(auth)/auth-alert.tsx
    - src/__tests__/components/auth-alert.test.tsx
key-decisions:
  - "zod 4 abort: true on the first check of each field gives one message per failing field (empty email yields one message)"
  - "Field error visibility reads submissionAttempts through useStore(form.store), because a Field render function does not re-render when only the form-level attempt count changes and an existing onChange error would stay hidden after submit"
  - "Forgot sent view uses a sentEmail state set from the submitted value"
requirements-completed: []
duration: ~15 min
completed: 2026-12-18
---

# Phase 49 Plan 04: Login and forgot-password on TanStack Form Summary

Login and forgot-password now use `useZodForm` with zod schemas from `src/lib/schemas.ts`, real `Label htmlFor` labels, `aria-invalid` plus `aria-describedby` error wiring through `Input`, first-invalid-field focus on a failed submit, and unchanged Better Auth calls and branches. All four auth schemas (including signup and reset) are in place for 49-07. The success alert text now uses `text-foreground` with a `text-success` icon.

## Tasks

| Task | Commit | Notes |
|------|--------|-------|
| 1 | 0e06d7a | schemas + constants; field-validation imports the constants from schemas; RED run `49-04-red1` (5 failed, missing exports); 41 green across schemas, server-only-guard, no-constant-copies |
| 2 | 0547098 | login migrated; RED run `49-04-red2` (10 of 11 failed against the old page); 70 green across login-page, auth-errors, auth-alert, google-button |
| 3 | 5ebac5c | forgot migrated, alert contrast; RED run `49-04-red3` (2 failed: alert class, label/focus); 31 green across forgot, auth-alert, reset, verify |

## Verification (P-GATE)

- lint `--max-warnings=0`: exit 0
- typecheck: exit 0
- test: 115 files, 1904 tests passed

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Existing errors not revealed on submit**
- **Found during:** Task 2 (invalid-email test)
- **Issue:** When the field already held an onChange error, the submit attempt did not re-render the Field, so the error stayed hidden.
- **Fix:** Subscribe to `submissionAttempts` with `useStore(form.store, ...)` in login and forgot.
- **Files:** login/page.tsx, forgot/page.tsx

**2. [Rule 3 - Test update, I-7] Existing sync tests no longer valid**
- `auth-errors.test.tsx` (login empty-fields) and `forgot-page.test.tsx` (empty/malformed) asserted synchronously and used the old `email-error`/`password-error` ids. Rewritten to async with `findByText`, `waitFor` focus and `login-password-error`, after the new behaviour was proven in the RED runs. `auth-alert.test.tsx` old `text-success` container assertion replaced after the new assertion was RED.

## Remainder for 49-07

Signup and reset forms still use `field-validation.ts` helpers (`emailError`, `newPasswordError`, `nameError`, `reportFieldErrors`, `fieldClass`); 49-07 migrates them to `signupFormSchema` and `resetFormSchema` and deletes that file. QUAL-05 and QUAL-06 are not marked complete here.

## Known Stubs

None.

## Threat Flags

None. Better Auth calls and the enumeration-safe sent copy are unchanged; the existing forgot tests stay green.

## Self-Check: PASSED

Commits 0e06d7a, 0547098, 5ebac5c exist; all listed files present.
