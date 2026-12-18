---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 11
subsystem: alt-text
tags: [alt-text, worker, launchd, bun-script]
requires: [49-06, 49-08]
provides:
  - scripts/alt-text-worker.ts (bun run alt:generate [--dry-run] [--limit N])
  - src/lib/alt-text-launchd.ts (ALT_WORKER_LABEL, renderAltWorkerPlist)
  - scripts/render-alt-worker-plist.ts (bun run alt:plist -- --worker-dir ... --env-file ...)
  - src/__tests__/lib/alt-text-worker-guard.test.ts (addendum guardrails)
affects: [49-15, 49-21, 49-22, 49-23]
key-files:
  created:
    - scripts/alt-text-worker.ts
    - scripts/render-alt-worker-plist.ts
    - src/lib/alt-text-launchd.ts
    - src/__tests__/lib/alt-text-launchd.test.ts
    - src/__tests__/lib/alt-text-worker-guard.test.ts
  modified:
    - package.json
key-decisions:
  - "The plist CLI must be invoked with a `--` separator (`bun run alt:plist -- --env-file ...`) because bun consumes a bare --env-file as its own flag"
  - "Child env comes from startVisionServer (vlmServerEnv, four keys); the script does not rebuild it"
  - "The Python child log is appended to a file in the OS temp dir, never inherited stdio"
requirements-completed: []  # QUAL-09 finishes in a later plan
duration: ~12 min
completed: 2026-12-18
---

# Phase 49 Plan 11: Worker script, launchd renderer, addendum guard Summary

Real-IO Bun entry for the alt-text worker (Prisma, R2 medium reads, loopback vision server, guarded updateMany writes, signal-safe child shutdown, exit 1 on any failure), a code-generated LaunchAgent plist (StartInterval 900 from the shared interval constant), and a guard test proving the no-AI-Gateway / no-upload-hook addendum. Nothing was run against live services.

## Task Commits

| Task | Commit | Notes |
|------|--------|-------|
| 1 launchd renderer + CLI | 0274a86 | 9 tests green |
| 2 worker script, package scripts, guard | 62b9ca2 | guard + scripts-guard + package-hygiene: 34 tests green |

## RED proofs

- `49-11-red1.log`: launchd test failed to import the missing `@/lib/alt-text-launchd` (no tests ran).
- `49-11-red2.log`: guard test failed at load because `scripts/alt-text-worker.ts` did not exist (no tests ran).

## Gates

Final P-GATE: lint --max-warnings=0 exit 0, typecheck exit 0, 125 files / 2048 tests passed. `plutil -lint` of the rendered plist: OK. `grep -cE "0\.0\.0\.0|8081|detached|db push" scripts/alt-text-worker.ts` prints 0; the same pattern set (KeepAlive included) prints 0 on the launchd module.

Smoke: `alt:generate --bogus` prints usage, exit 1. With `env -i` and `bun --no-env-file`, the script prints `Missing required env:` followed by five names only, exit 1.

## Deviations from Plan

**1. [Rule 3 - Blocking] `bun run alt:plist --env-file X` swallowed by bun**
- Found during: Task 2 smoke. Bun treats `--env-file` as its own flag and failed with a safe-chain "not found" error.
- Fix: invoke with `--`; usage text and header comment in `scripts/render-alt-worker-plist.ts` updated (committed in 62b9ca2, one more file than the plan lists for that commit). The 49-23 install step must use the `--` form.

**2. [Process] Missing-env smoke reached the database read path**
- The plan's inline-blanked variables (`DATABASE_URL= ...`) did not stop `.env.local` loading in Bun 1.4.5 for every name, so the script passed the env check and ran the candidate `findMany`. It failed with Prisma code P2022 (column missing; the 49-16 migration is not deployed), so the read returned nothing and no write path was reached (dry-run, and the failure came before any candidate existed). No rows written, no vision server started, no secrets printed. The reliable form is `env -i ... bun --no-env-file run ...`, used for the recorded smoke.

**3. [Rule 1 - Bug] Unused imports and spawn env typing** found by lint/typecheck before the Task 2 commit (removed `ALT_VLM_HOST`, `ALT_VLM_PORT`, `vlmServerEnv`; cast env to `NodeJS.ProcessEnv`). No behavior change.

## Threat coverage

T-49-39 (names-only env error, codes-only failure line, child log in tmpdir), T-49-40 (guard test checks every `photo.updateMany` where clause for `altReviewedAt: null`, `NOT_DELETED`, `altRequestedAt: guard.requestedAt`), T-49-41 (no 0.0.0.0 anywhere; args fixed in 49-03), T-49-42 (SIGINT/SIGTERM stop the child, no detached spawn), T-49-43 (absolute-path check, XML escaping, tested), T-49-44 (documented in 49-15/49-21).

## Known Stubs

None.

## Self-Check: PASSED

Files exist; commits 0274a86 and 62b9ca2 exist.
