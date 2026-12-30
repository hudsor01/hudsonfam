---
phase: 47-correctness-data-integrity
plan: 13
subsystem: backup
tags: [backup, github-actions, pg_dump, rclone, r2, neon, runbook]
requires:
  - "47-09 (Trash, purge cron, CRON_SECRET)"
  - "47-11 (public photo cache tag; runbook cache-refresh steps)"
  - "47-12 (clean tree at 9ddd97e)"
provides:
  - ".github/workflows/backup.yml: nightly (23 7 * * * UTC) + workflow_dispatch backup job; pg_dump -Fc over BACKUP_DATABASE_URL with a PGDG PG18 client, pg_restore --list check, upload to <backup>/db/, keep newest 30; add-only rclone copy of the main bucket to <backup>/r2/"
  - "src/__tests__/lib/backup-workflow.test.ts: DATA-06 / D-13 static guard for the workflow and D-14 runbook rules (15 tests)"
  - "docs/backup-restore-runbook.md: nine sections incl. owner setup checklist and the Restore test record table for 47-18"
affects: [47-18, 47-19, 47-21]
tech-stack:
  added: []
  patterns:
    - "Workflow secrets reach scripts only as env values; no ${{ }} expression inside any run body; every run body starts with set -euo pipefail"
    - "Pinned non-action tools: rclone by version + SHA256 (sha256sum -c before unzip); PGDG apt key by primary fingerprint before the source line"
    - "Runbook commands pass values with docker -e NAME (no value) and quoted heredocs, so secrets never appear on a command line"
key-files:
  created:
    - .github/workflows/backup.yml
    - src/__tests__/lib/backup-workflow.test.ts
    - docs/backup-restore-runbook.md
  modified: []
decisions:
  - "rclone install runs with if: !cancelled() and the photo mirror runs on !cancelled() && steps.rclone.outcome == 'success', so photos are still mirrored when the PostgreSQL install or the dump fails; prune runs only on steps.dump.outcome == 'success'"
  - "Runbook uses <main-bucket> / <backup-bucket> placeholders instead of the planned bucket name (owner instruction: no bucket ids or real values in docs/); the static test forbids hudsonfam-photos / hudsonfam-backup in the runbook"
  - "Restore test record has an Outcome column in addition to the planned columns, because 47-18 records PASS per row"
metrics:
  duration: 10min
  completed: 2026-12-14
  tasks: 2
  files: 3
---

# Phase 47 Plan 13: Nightly backup workflow and runbook Summary

A nightly GitHub Action now dumps the database over a read-only role with a PGDG PostgreSQL 18 client, checks the archive, uploads it to the backup bucket under `db/` (newest 30 kept), and copies the main R2 bucket into the backup bucket under `r2/` with `rclone copy` only. `docs/backup-restore-runbook.md` covers every recovery path and the owner setup, with placeholders only. DATA-06 second half (D-11..D-14, D-19) is done in code; the owner creates the bucket, tokens, role and secrets in 47-18, and the workflow's first real run is verified after the merge in 47-21.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | 361a818 | `feat(47-13): nightly database dump and R2 mirror workflow` (backup.yml, backup-workflow.test.ts) |
| 2 | e99498d | `docs(47-13): backup and restore runbook` (runbook, test extended) |

## Pins verified at execution (2026-12-14)

- rclone v1.76.1: `rclone-v1.76.1-linux-amd64.zip` downloaded into the session scratchpad only (not extracted, not executed); local SHA256 `76e009a1d5d9325eeec3f9e0f6140c48f7b06a8cc66cec4d8ce8f1024ffa6c31` equals the plan's pin and the line in `downloads.rclone.org/v1.76.1/SHA256SUMS`. Archive layout `rclone-v1.76.1-linux-amd64/rclone` confirmed with `unzip -l`.
- PGDG key `ACCC4CF8.asc` downloaded into the scratchpad: `gpg --show-keys --with-colons` primary fingerprint `B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8`, as pinned.
- rclone R2 remote settings (`type s3`, `provider Cloudflare`, `region auto`, `no_check_bucket` for bucket-scoped tokens) taken from the v1.76.1 README shipped in the same zip.

## Workflow shape

`on: schedule (23 7 * * *) + workflow_dispatch`; `permissions: contents: read`; `concurrency: backup`, no cancel; `ubuntu-24.04`, 30 min; no `actions/checkout`, no `uses:` at all. Job env: `RCLONE_CONFIG_SRC_*` / `RCLONE_CONFIG_DST_*` (type, provider, region auto, key id, secret, endpoint from `R2_ACCOUNT_ID`, no_check_bucket) and `SRC_BUCKET` / `DST_BUCKET`. Steps: PG18 client (fingerprint check before the apt source) -> rclone (SHA256 before unzip; version line must equal `rclone v1.76.1`) -> server version check (fails when server major > 18) -> dump / `pg_restore --list` / `copyto db/hudsonfam-<UTC>.dump` / listing confirmation / size to the job summary -> prune to newest 30 (only `deletefile` under `/db/`) -> mirror (`rclone copy src:$SRC_BUCKET dst:$DST_BUCKET/r2 --checksum --transfers 8 --fast-list`, object count and size to the summary).

## Gate

| Step | Result |
|------|--------|
| `node -e "require('yaml').parse(...)"` (yaml 2.9.1, transitive, read-only) | exit 0; triggers `schedule`, `workflow_dispatch`; 6 steps |
| `bash -n` on every extracted run body | 6/6 ok |
| `bunx vitest run src/__tests__/lib/backup-workflow.test.ts` | 15 passed (10 workflow, 5 runbook); RED before backup.yml existed |
| Mutation checks (scratch copy, restored byte-identical) | `rclone sync`, `set -euxo`, deletefile outside `/db/`, a `pull_request` trigger, a secret in a run body, a renamed heading, an email, a literal host, a literal password: each fails the suite |
| Task 1 gate: typecheck, lint, test | exit 0; 101 files / 1793 tests |
| Task 2 gate: typecheck, lint, test | exit 0; 101 files / 1798 tests |
| `grep -c "rclone sync\|rclone move\|upload-artifact\|set -x" backup.yml` | 0 |
| `grep -c <rclone sha256>` / `grep -c <PGDG fingerprint>` / `grep -c pull_request` | 1 / 1 / 0 |
| `grep -c "^## " runbook` / email grep | 9 / 0 |
| actionlint | not installed; not run (plan: do not install) |

## Owner inputs needed in 47-18

GitHub repository secrets (names only): `BACKUP_DATABASE_URL`, `R2_ACCOUNT_ID`, `R2_SRC_ACCESS_KEY_ID`, `R2_SRC_SECRET_ACCESS_KEY`, `R2_SRC_BUCKET`, `R2_DST_ACCESS_KEY_ID`, `R2_DST_SECRET_ACCESS_KEY`, `R2_DST_BUCKET`. Plus: private backup bucket; token A Object Read on the main bucket only; token B Object Read & Write on the backup bucket only; `backup_ro` role SQL (runbook "Owner setup", step 4) on the production branch; `BACKUP_DATABASE_URL` on the direct (non-pooler) host with `sslmode=require`; `CRON_SECRET` in Vercel Production and a redeploy.

## Deviations from Plan

**1. [Rule 2 - Robustness] rclone install and mirror conditions**
- **Found during:** Task 1
- **Issue:** With the planned `if: !cancelled()` only on the mirror, a failed PostgreSQL install would skip the rclone install (default `success()`), and the mirror would then fail on a missing binary, so photos would not be copied when the database half failed.
- **Fix:** rclone install `if: ${{ !cancelled() }}` (id `rclone`); mirror `if: ${{ !cancelled() && steps.rclone.outcome == 'success' }}`; prune `if: ${{ steps.dump.outcome == 'success' }}` (explicit form of "only when step 4 succeeded"). The test pins all three.
- **Commit:** 361a818

**2. [Rule 1 - Robustness] No early-exit readers in pipefail pipelines**
- **Found during:** Task 1
- **Issue:** `rclone lsf | grep -qx` under `pipefail` can fail spuriously when grep exits early and rclone gets SIGPIPE.
- **Fix:** the upload confirmation uses `grep -Fx ... > /dev/null` (reads all input); `rclone version` is written to a file and its first line compared, not piped to `head`. Prune sorts with `LC_ALL=C sort`.
- **Commit:** 361a818

**3. [Rule 2 - R2 config] `RCLONE_CONFIG_{SRC,DST}_REGION: auto`**
- Added per the rclone v1.76.1 R2 documentation (all R2 buckets are in region `auto`).
- **Commit:** 361a818

**4. [Owner instruction] Bucket names as placeholders in the runbook**
- The plan names the backup bucket in the owner checklist; the executor brief forbids bucket ids or real values in `docs/`. The runbook uses `<main-bucket>` / `<backup-bucket>` throughout, and the static test forbids `hudsonfam-photos` / `hudsonfam-backup` there. 47-18 can name the bucket in its own checklist.
- **Commit:** e99498d

**5. [Plan alignment] Restore test record**
- Added an `Outcome` column (47-18 records PASS per row). The test pins the header row only, not the "fills the first row" line, so 47-18 can replace that line and add a row without touching the test (47-18 commits only runbook, STATE and its summary).
- **Commit:** e99498d

**6. [Rule 2 - Secret handling] Runbook commands keep values off command lines**
- Values are read with `printf '<label>: '; read -rs VAR; echo` (works in zsh and bash), passed to containers with `docker -e NAME` (no value), and expanded inside the container via `sh -c '...'` or quoted heredocs, so they never appear in `ps` output or shell history.
- **Commit:** e99498d

**7. [Process] Task 1 commit message written with a shell heredoc**
- P-COMMIT asks for the Write tool; the Task 1 message file in the scratchpad was created with a heredoc. Content and trailer are as required. Task 2 used the Write tool.

## Known Stubs

- `docs/backup-restore-runbook.md` "Restore test record": header row only, with the line "No restore test is recorded yet; the 47-18 rehearsal fills the first row." Intentional; 47-18 (D-15) fills it.

## Threat Flags

None beyond the plan's register. T-47-48 (no artifacts, token tables' data excluded), T-47-49 (env-only secrets, no tracing, counts/sizes only in summaries; test-enforced), T-47-50 (contents: read, no PR/push triggers, two scoped tokens, read-only role), T-47-51 (SHA256 and fingerprint checks before use), T-47-52 (copy only; deletefile limited to db/ after a verified upload), T-47-53 (strict mode, archive check, job summary, runbook monthly check) are in place. Job logs are public: rclone runs at default verbosity, so object keys are not listed on success.

## Self-Check: PASSED

- FOUND: .github/workflows/backup.yml, src/__tests__/lib/backup-workflow.test.ts, docs/backup-restore-runbook.md
- FOUND commits: 361a818, e99498d
