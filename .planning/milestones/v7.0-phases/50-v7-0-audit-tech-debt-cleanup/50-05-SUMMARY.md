---
phase: 50-v7-0-audit-tech-debt-cleanup
plan: 05
subsystem: env-validation
tags: [env, boot-validation, AUTHZ-08, IN-02, IN-03, D-12, D-13]
requires: []
provides:
  - "REQUIRED_SERVER_ENV derived from SERVER_ENV_SCHEMA (no second list)"
  - "BETTER_AUTH_SECRET must be at least 32 characters after trim at boot"
affects: [Vercel production and preview boot]
tech-stack:
  added: []
  patterns: ["required-name list derived from schema via safeParse(undefined)"]
key-files:
  modified:
    - src/lib/env.ts
    - src/__tests__/lib/env.test.ts
    - src/__tests__/lib/instrumentation.test.ts
key-decisions:
  - "Better Auth 1.7.30 only warns on short secrets, so the boot check is the enforcement"
requirements-completed: [AUTHZ-08]
duration: 15min
completed: 2026-12-20
---

# Phase 50 Plan 05: Derived required env list and 32-character secret Summary

`REQUIRED_SERVER_ENV` is now computed from `SERVER_ENV_SCHEMA.shape` (a key is required when its schema rejects undefined), and `BETTER_AUTH_SECRET` is `z.string().trim().min(32)`, so Vercel production and preview refuse to boot with a weak secret.

## Better Auth 1.7.30 finding (D-13)

`validateSecret` in `better-auth/dist/context/create-context.mjs` throws only when the secret is missing or equals the default secret in production. A secret under 32 characters (or low entropy) only logs a warning. Nothing in Better Auth fails on a short secret, so our boot check in `src/lib/env.ts` is the enforcement.

## Commits
- 714d305 feat(50-05): derive required env list and require 32-char BETTER_AUTH_SECRET

## Verification
- env, instrumentation and no-constant-copies tests pass (27 tests), including the derived-list equivalence per key, 31/32-character boundary, trim, and no-value-leak assertions.
- `bun run typecheck` and `bun run lint` (max-warnings=0) clean.

## Owner gate (Task 2, D-13)

Owner confirmed on 2026-12-20: BETTER_AUTH_SECRET in Vercel Production and Preview are both 32+ characters. No scope was replaced. Claude never read the value or its length.

## Deviations from Plan

None - plan executed exactly as written.

## Self-Check: PASSED
