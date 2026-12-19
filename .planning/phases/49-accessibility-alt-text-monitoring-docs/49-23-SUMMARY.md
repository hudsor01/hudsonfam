---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 23
subsystem: alt-text
tags: [launchd, launchagent, owner-gate-5]
requires: [49-22]
provides:
  - The alt-text worker runs every 15 minutes from the self-updating clone (QUAL-09, D-15, D-18 gate 5)
affects: []
key-files:
  created: []
  modified:
    - scripts/alt-text-worker.ts
    - scripts/alt-worker-run.sh
    - src/lib/alt-text-worker.ts
    - src/__tests__/lib/alt-text-worker.test.ts
    - src/__tests__/lib/alt-worker-run.test.ts
    - .planning/STATE.md
metrics:
  tasks: 3
  files: 6
requirements-completed: [QUAL-09]
---

# Phase 49 Plan 23: Install the alt-text LaunchAgent (gate 5) Summary

The LaunchAgent `com.thehudsonfam.alt-text-worker` is installed and loaded. The first kickstarted run found no work, exited 0 and started no vision server. It did log two lines, so a fix makes later idle runs silent.

## Task 1: Render

- The plist was rendered from code with `bun run alt:plist -- --worker-dir ... --env-file ...`, and `plutil -lint` passed.
- ProgramArguments: `/bin/sh <clone>/scripts/alt-worker-run.sh <bun> <env-file>`.
- WorkingDirectory: the clone.
- Settings: StartInterval 900, RunAtLoad false, no KeepAlive.
- Environment: HOME and PATH only.
- Logs: `~/Library/Logs/hudsonfam-alt-worker/worker.log` and `worker.err.log`.

## Task 2: Gate 5

The owner was asked whether to install the LaunchAgent with the listed commands and start one run now. They replied "continue", which was accepted as the answer to that named question.

## Task 3: Install, quiet run, record

- **Install:** created the log directory, copied the plist to `~/Library/LaunchAgents/com.thehudsonfam.alt-text-worker.plist`, then ran `launchctl bootstrap gui/$(id -u) ...`.
- **`launchctl print` after bootstrap:** `state = not running`, `runs = 0`, `last exit code = (never exited)`, `run interval = 900 seconds`.
- **Kickstart:**
  - After the run, launchd reported `runs = 1` and `last exit code = 0`.
  - `pgrep -f mlx_vlm.server` was empty throughout (polled every 2 s), and port 8082 had no listener.
  - `worker.err.log` was empty.
  - `worker.log` got two lines: `Mode: write suggestions` and `candidates=0 written=0 wouldWrite=0 failed=0 skipped=0 ms=0`. The update step printed nothing, because the clone was already at `origin/main` 0547b8d.
- **Counts:** `~/Library/LaunchAgents` went from 11 to 12 entries, the baseline plus 1.
- **8081:** `com.mlx.general-chat` was still running with the same pid as the 49-17 baseline, and `/v1/models` returned 200.
- **Clone:** clean at 0547b8d.
- **STATE.md:** Operations has a new "Alt-text LaunchAgent installed 2026-12-19" entry. It records the label, the interval, the log paths and the stop command. It also says the clone updates itself, so merges need no manual step. That replaces the plan's "update the clone after merges" wording, which no longer applies since 49-21.

## Deviations

- **[Rule 1, bug] Idle runs were not quiet.** The plan requires an idle run to leave `worker.log` empty or unchanged, but the first run wrote the mode line and a zero-count summary. At 96 runs a day that is about 190 lines a day of no information.
  - **The fix (0ca729d):**
    - The worker takes `--quiet`, and `scripts/alt-worker-run.sh` passes it.
    - A quiet run prints no mode line, and prints the counts line only when there were candidates. The worker's own per-run summary is unchanged.
    - Argument parsing moved into `src/lib/alt-text-worker.ts` as `parseAltWorkerArgs`, and the CLI lines moved into `altRunReport`, so both are unit tested (5 new tests). The `alt-worker-run.sh` exec expectation now includes `--quiet`.
    - Usage is now `bun run alt:generate [--dry-run] [--limit N] [--quiet]`.
  - **Checks:** the full suite passed (129 files, 2100 tests), and typecheck and lint were clean. A hermetic CLI smoke (`env -i ... --no-env-file`) showed that `--bogus` prints the usage and exits 1, and that `--quiet` is accepted and reaches the env check.
  - **Until this reaches `main`,** the clone runs the old code, and each idle run logs those two lines. The next run after the merge fast-forwards the clone and goes silent. No plist change is needed.
- The orchestrator ran the install commands itself, because the owner gave the go to it directly.

## Pending owner decision

These commits are on `phase/49-closeout-3` and not yet on `origin/main`. They are waiting for the owner's go to push and open a close-out PR:

- bcb5f4a docs(49-21): plan summary
- 1faf226 docs(49-22): plan summary
- 0ca729d fix(49-23): scheduled alt-text runs log nothing when idle (QUAL-09)
- docs(49-23): plan summary (this file and STATE.md)
