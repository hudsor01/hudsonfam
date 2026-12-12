---
phase: 44-http-hardening-exposure
plan: 12
subsystem: authz
tags: [upload-route, zod, my-menu, invite, typed-errors]
requires: ["44-11"]
provides:
  - POST /api/photos zod-parsed text fields with 400 invalid_fields
  - upload form copy mapping for invalid_fields
  - validated getMenuRecipes, startInviteSignup, /api/invite/validate
affects: []
key-files:
  modified:
    - src/app/api/photos/route.ts
    - src/__tests__/api/photos-upload-validation.test.ts
    - src/app/(dashboard)/dashboard/photos/upload/prepare-image.ts
    - src/__tests__/components/prepare-image.test.ts
    - src/app/(public)/my-menu/actions.ts
    - src/app/(auth)/signup/actions.ts
    - src/app/api/invite/validate/route.ts
    - src/__tests__/lib/signup-actions.test.ts
    - src/__tests__/api/invite-validate.test.ts
  created:
    - src/__tests__/lib/my-menu-actions.test.ts
decisions:
  - "Text-field zod parse runs right after the file check and before the collection lookup; other check order unchanged."
  - "Malformed menu slugs return [] silently; malformed invite tokens reuse INVITE_REQUIRED / 'Invalid invite token' with no DB call."
metrics:
  completed: 2026-12-12
  tasks: 2
  files: 10
requirements: [AUTHZ-07]
---

# Phase 44 Plan 12: Upload route, my-menu and invite validation Summary

POST /api/photos now zod-parses collectionId/published/title/caption/takenAt (400 `invalid_fields` with UPLOAD_COPY.invalidFields, nothing created), the upload form maps that code to the locked copy, and my-menu slugs plus invite tokens are validated server-side with generic refusals.

## Commits

- e354692: feat(44-12): zod-validate upload form fields with readable 400 (AUTHZ-07)
- 89390f7: feat(44-12): validate my-menu slugs and invite tokens server-side (AUTHZ-07)

## Verification

Full vitest: 69 files, 1151 tests passed. tsc clean. eslint (src, scripts) clean. `next build` not run.

## Deviations from Plan

- The file check now precedes the field parse (the plan placed the parse "right after formData()"); the file is still checked first as before, so "No file provided" is unchanged. No other deviation.
- Tests ran via the local vitest/tsc/eslint binaries rather than `bun run`.

## Known Stubs

None.

## Self-Check: PASSED
