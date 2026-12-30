---
phase: 45-account-lifecycle-email
plan: 02
subsystem: email
tags: [email, resend, env, rate-limit, security]
requires: ["45-01"]
provides:
  - "src/lib/email.ts server-only Resend fetch transport (sendTemplatedEmail, sendAuthEmail, escapeUserName, withVerifyCallback, consumeRecipientCap)"
  - "RESEND_API_KEY required and always enforced at boot"
  - "Default MSW guard handler for api.resend.com"
affects: [45-04]
key-files:
  created:
    - src/lib/email.ts
    - src/__tests__/lib/email.test.ts
  modified:
    - src/lib/env.ts
    - src/__tests__/lib/env.test.ts
    - src/__tests__/mocks/handlers.ts
    - src/__tests__/mocks/prisma.ts
    - src/__tests__/lib/server-only-guard.test.ts
    - src/lib/email-templates.ts
key-decisions:
  - "Recipient cap is one atomic $queryRaw upsert on rateLimit; lastRequest stores the window end so Better Auth pruning keeps the row for the hour; fails open on DB error"
  - "Idempotency-Key = kind/sha256(token)[0:40]; one retry on thrown fetch or 5xx with identical key"
duration: 10min
completed: 2026-12-12
---

# Phase 45 Plan 02: Resend Transport Summary

Plain-fetch Resend transport sending by hosted-template alias with pinned payload, typed failures, idempotency, name escaping, forced verify callback, HMAC-keyed per-recipient cap (3/hour), and RESEND_API_KEY enforced at boot in every environment.

## Commit

- 99f0469 feat(45-02): Resend fetch transport, per-recipient cap and required RESEND_API_KEY (both tasks, single commit per plan acceptance)

## Deviations from Plan

**[Rule 3 - Blocking] Reworded comment in src/lib/email-templates.ts.** The 45-01 header comment contained the string "server-only", which failed the new CLIENT_SAFE_MODULES guard (no file may contain that string). Comment reworded; no behavior change.

## Verification

Full suite 73 files / 1238 tests pass; `tsc --noEmit` clean. Default MSW 500 handler confirmed wired through server.ts before any send test ran; no real network call to Resend.

## Known Stubs

None.

## Self-Check: PASSED
