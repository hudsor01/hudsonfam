---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 21
subsystem: mac-runtime
tags: [worker, clone, self-update, gate-3]
requires: [49-19]
provides:
  - "~/Developer/hudsonfam-worker: dedicated clone on main with locked dependencies and generated Prisma client (D-15, D-18 gate 3)"
  - scripts/alt-worker-run.sh self-update wrapper (owner-requested addition, PR 42)
affects: [49-22, 49-23]
key-files:
  created:
    - scripts/alt-worker-run.sh
    - src/__tests__/lib/alt-worker-run.test.ts
  modified:
    - src/lib/alt-text-launchd.ts
    - src/__tests__/lib/alt-text-launchd.test.ts
    - .planning/STATE.md
metrics:
  tasks: 2
  files: 5
requirements-completed: []
---

# Phase 49 Plan 21: Worker clone (gate 3) Summary

The worker clone exists on main and runs clean. It also brings itself up to date before every run. The owner asked for that, because a plain clone would go stale.

## Owner-requested addition: self-update (PR 42)

- **Why:** the owner asked whether the clone would go out of date. A plain clone only changes on a manual pull, so worker, prompt or schema changes on main would not reach it.
- **What:** `scripts/alt-worker-run.sh` is now the LaunchAgent entry. Before each run it:
  - fast-forwards the clone to origin/main;
  - skips the update if the tree is dirty, the clone is off main, the fetch fails, or main is not a fast-forward;
  - reinstalls with `bun install --frozen-lockfile` only when `bun.lock` or `package.json` changed;
  - runs `prisma generate` on a schema-only change;
  - then always execs the worker.
- **Safe Chain:** launchd does not load the shell wrapper, so the script calls the Safe Chain binary directly. If that binary is missing, or the install or generate step fails, the script rolls back to the previous commit and the worker runs the old code. It never installs without Safe Chain.
- **Plist:** ProgramArguments is now `/bin/sh <clone>/scripts/alt-worker-run.sh <bun> <env-file>`. The environment is still HOME and PATH only.
- **RED first:** the launchd test failed on the new arguments. All 10 tests in the new run-script file failed while the script was missing.
- **Gate:** lint 0 warnings, typecheck 0, 129 files / 2095 tests.
- **Deviation:** RED commit a894bb0 also fails typecheck, on a missing `NODE_ENV` in the test env typing. That is not only the missing-module case. b0c04d2 fixed it, and history was not rewritten.
- **Owner go:** the owner was asked one question naming push, PR, merge after checks, then clone and install, and replied "you do it for me". PR 42: all 4 required checks passed, merged as 0547b8d.

## Gate 3: clone and install

- `git clone --branch main` into `~/Developer/hudsonfam-worker`: HEAD 0547b8d, which equals origin/main, on branch main.
- `bun install --frozen-lockfile` through the Safe Chain binary, with a placeholder `DIRECT_DATABASE_URL`, exited 0 with 903 packages. The install log has no warning, error or block lines.
- `git status --porcelain` in the clone: 0 lines, so the lockfile is untouched.
- `.env*` files in the clone: 0.
- `generated/prisma` is present.
- `scripts/alt-worker-run.sh` is mode 100755.
- `bun run alt:generate --bogus`, run with `env -i` and `--no-env-file`, printed the usage line and exited 1.

## Deviations

- The owner's question named all of these commands, and the orchestrator ran them itself.
- The close-out work moved to `phase/49-closeout-3`, cut from origin/main after PR 42.
