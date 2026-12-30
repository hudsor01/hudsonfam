# Phase 47: Correctness & Data Integrity - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-14
**Phase:** 47-correctness-data-integrity
**Areas discussed:** Canonical host, Deleting users vs their content, Deleted-photo recovery, Backup copy + restore test

---

## Canonical host

| Option | Description | Selected |
|--------|-------------|----------|
| www | Matches the live apex→www 308; code-only change | ✓ |
| apex | Flip Vercel to www→apex; needs a Vercel domain change | |

**User's choice:** www

## Deleting users vs their content

| Question | Options | Selected |
|----------|---------|----------|
| Photos of a deleted user | Block the delete / Keep photos, clear uploader / Delete with user | Block the delete |
| Album creator, invite creator, invite used-by | Keep rows, clear the user / Block the delete | Keep rows, clear the user |

## Deleted-photo recovery

| Question | Options | Selected |
|----------|---------|----------|
| Mechanism | Soft delete + Trash / R2 trash/ prefix only | Soft delete + Trash |
| Window | 30 days / 7 days / 90 days | 30 days |
| Who restores | Owner only / Uploader + owner | Owner only |
| Purge | Daily auto-purge + Empty Trash / Auto-purge only / Manual only | Daily auto-purge + Empty Trash |

## Backup copy + restore test

Context given: Neon history retention on the project is 6 hours (21600 s).

| Question | Options | Selected |
|----------|---------|----------|
| R2 copy destination | Second R2 bucket / Local copy on this Mac / Both | Second R2 bucket |
| DB protection beyond 6h PITR | Nightly pg_dump keep 30 / Raise Neon retention / Both | Nightly pg_dump, keep 30 |
| How backups run | Scheduled GitHub Action / Script by hand | Scheduled GitHub Action |

## Claude's Discretion

Dashboard pagination (shadcn Pagination, ~48/page), slug handling (title-derived, `album` fallback, -N suffix, reserved-slug error), sortOrder fix, cache tag naming, scripts cleanup, Trash UI styling.

## Deferred Ideas

- Full-resolution originals (UPL-F1)
- "Delete user" admin feature
- Raising Neon history retention
