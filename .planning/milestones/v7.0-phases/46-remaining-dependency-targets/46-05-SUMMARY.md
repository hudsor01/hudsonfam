---
phase: 46-remaining-dependency-targets
plan: 05
subsystem: deps
tags: [deps, msw, test-infra]
requires:
  - phase: 46-04
    provides: vitest 5.1.2 + jest-dom 8.0.0
provides:
  - "msw 3.0.10 with onUnhandledFrame: 'warn'; MSW harness guard test"
affects: []
tech-stack:
  added: ["msw 3.0.10"]
  patterns: ["server.listen({ onUnhandledFrame: 'warn' })"]
key-files:
  created:
    - src/__tests__/lib/msw-harness.test.ts
  modified:
    - package.json
    - bun.lock
    - src/__tests__/setup.ts
key-decisions:
  - "Guard test probes a non-loopback host (.invalid) because msw 3 skips unhandled warnings for loopback"
requirements-completed: [DEPS-09]
duration: ~15 min
completed: 2026-12-13
---

# Phase 46 Plan 05: msw 3.0.10 Summary

msw upgraded to 3.0.10 with `onUnhandledFrame: 'warn'` and a guard test that pins the Resend default 500 handler and the unhandled-request warning.

## Commits

- 92db00a `test(46-05): guard MSW harness (Resend default 500, warn on unhandled)`
- 075557c `test(46-05): use a non-loopback probe host (msw 3 skips loopback warnings)`
- e9e57be `chore(46-05): land msw 3.0.10 with onUnhandledFrame warn` (package.json, bun.lock, setup.ts)

## P-LOCK

- New names: @msw/url 0.1.3, get-east-asian-width 1.7.0. Both passed the age and repository checks.
- `bun pm untrusted`: 0 untrusted dependencies with scripts (re-confirmed before commit).
- Lock diff saved at /private/tmp/claude-501/s/719011484484/scratchpad/lockdiff-46-05.txt.

## P-GATE (final state, e9e57be)

- `bun install --frozen-lockfile`: ok, no changes.
- Typecheck: ok. Lint: ok.
- Test: 80 files, 1357 tests, all passed. The guard test (both cases) is green.
- Build: exit 0.
- Working tree clean afterwards (apart from the untracked/ignored CLAUDE.md).

## Deviations from Plan

**1. [Rule 1 - Bug] Guard test 2 failed on msw 3 with a loopback probe**
- **Found during:** Task 2
- **Root cause:** msw 3 no longer prints the unhandled-request warning for loopback hosts (127.0.0.1, localhost). Such requests now fail with a connection error instead of a warning. `.invalid` and `example.com` hosts still warn with `onUnhandledFrame: 'warn'`.
- **Fix:** Probe URL changed from `http://127.0.0.1:9/msw-harness-unhandled` to `http://msw-harness-unhandled.invalid/path`. The expectation is now `toContain("msw-harness-unhandled.invalid/path")`. The assertion is just as strong: a warning must be emitted and must name the URL. Test 1 (Resend 500) is untouched.
- **Commit:** 075557c

## Loopback references in other tests

Files under src/__tests__ that mention 127.0.0.1 or localhost: prod-readiness, production-bugs, lib/env, lib/auth-account-lifecycle, lib/auth-integration, api/invite-validate, lib/auth-origins, api/images-auth, api/placeholder-svg. A grep for `fetch(...127.0.0.1|localhost)` and for fetch/http calls on those lines found no fetch targets in any of them. They use these hosts as origin or URL strings (trusted origins, request URLs passed straight to route handlers, env values). None relies on an MSW unhandled-request warning. The full suite passes unchanged.

## Test results

Before (46-04): 79 files, 1355 tests. After: 80 files, 1357 tests, 0 failures. No skips or loosened assertions. The Resend default 500 handler and `onUnhandledFrame: 'warn'` remain.

## Known Stubs

None.

## Self-Check: PASSED

Commits 92db00a, 075557c and e9e57be exist; package.json and bun.lock were committed together.
