---
phase: 47-correctness-data-integrity
plan: 09
subsystem: trash
tags: [trash, purge, cron, image-proxy, server-actions, security]
requires:
  - "47-03 (Photo.deletedAt/deletedById, src/lib/soft-delete.ts: TRASHED, trashCutoff, TRASH_RETENTION_DAYS)"
  - "47-04 (deletePhoto is a soft delete; dashboard reads filter NOT_DELETED)"
  - "47-08 (clean tree at 184d18c)"
provides:
  - "src/lib/trash.ts (server-only): PURGE_BATCH 100, purgePhotos({ ids?, olderThan? }) -> { purged, failed, remaining }, purgeExpiredTrash(now)"
  - "src/lib/trash-actions.ts: restorePhoto, purgePhoto, emptyTrash (owner only)"
  - "GET /api/cron/purge-trash behind Bearer CRON_SECRET (timingSafeEqual over SHA-256, fail closed, no-store, counts only)"
  - "vercel.json: daily cron 17 6 * * * (UTC) for /api/cron/purge-trash"
  - "CRON_SECRET optional in SERVER_ENV_SCHEMA (min 16 when set)"
  - "Image proxy: trashed photo -> owner-only stream (private, no-store, noindex); everyone else a no-store 404"
affects: [47-10, 47-11, 47-13, 47-18, 47-21]
tech-stack:
  added: []
  patterns:
    - "Permanent purge: guarded `deleteMany({ where: { id, deletedAt: { not: null } } })` first, R2 `deleteImageFiles` only when count === 1; R2 failures counted and logged by id, never thrown"
    - "Cron auth: `!!secret && timingSafeEqual(sha256(given), sha256(`Bearer ${secret}`))`; 401 JSON with NO_STORE_HEADERS; no query params; no `dynamic` export"
key-files:
  created:
    - src/lib/trash.ts
    - src/lib/trash-actions.ts
    - src/app/api/cron/purge-trash/route.ts
    - vercel.json
    - src/__tests__/lib/trash.test.ts
    - src/__tests__/lib/trash-actions.test.ts
    - src/__tests__/api/cron-purge-trash.test.ts
  modified:
    - src/lib/env.ts
    - src/app/api/images/[...path]/route.ts
    - src/__tests__/lib/server-only-guard.test.ts
    - src/__tests__/lib/env.test.ts
    - src/__tests__/api/images-auth.test.ts
    - src/__tests__/lib/soft-delete-filters.test.ts
decisions:
  - "A trashed photo skips the existing unpublished-photo session check (`requiresAuth = !published && !deletedAt`): it already passed the stricter owner check, so the proxy reads the session once"
  - "server-only-guard's client-import regex now includes `@/lib/trash`, so a client component importing the purge helper fails the scan (client code imports `@/lib/trash-actions`, which the regex does not match)"
  - "purgePhoto treats `purged 0 and failed 0` as NOT_FOUND; a purged row with a failed R2 cleanup is still ok (the helper logs it)"
metrics:
  duration: 5min
  completed: 2026-12-14
  tasks: 3
  files: 13
---

# Phase 47 Plan 09: Trash server side Summary

The server side of the Trash (DATA-06): the owner can restore or permanently delete trashed photos, a daily Vercel cron at 06:17 UTC purges anything trashed more than 30 days ago behind a constant-time CRON_SECRET check that fails closed, and the image proxy serves a trashed photo only to an owner session with private, no-store, noindex headers.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | 45e4537 | `feat(47-09): owner-only restore and purge with DB-first guarded deletes` |
| 2 | ae03fe1 | `feat(47-09): daily Trash purge cron behind CRON_SECRET` |
| 3 | d771842 | `fix(47-09): image proxy hides trashed photos except from the owner` |

## What changed

**trash.ts (new, server-only)**
- Candidates: `photo.findMany` on `deletedAt: { not: null }` (plus `lt: olderThan` for the cron, plus `id: { in: ids }` for one photo), `select { id, originalPath }`, `orderBy [deletedAt asc, id asc]`, `take: 100`.
- Per row: the guarded `deleteMany` first. A count other than 1 (restored or purged meanwhile) skips the row and leaves R2 alone. CollectionPhoto rows cascade and cover pointers null out through the existing FKs.
- After a count of 1: `deleteImageFiles(id, originalPath)` in try/catch. A failure adds to `failed` and logs `console.error("purge: R2 cleanup failed", { id }, errorSummary(err))`.
- `remaining` = `photo.count` on the same filter. `purgeExpiredTrash(now)` = `purgePhotos({ olderThan: trashCutoff(now) })`.

**trash-actions.ts (new, "use server")**
- Each action starts with `requireRole(["owner"])` (exactly 3 calls), then `idSchema`.
- `restorePhoto`: `updateMany` where `{ id, deletedAt: { not: null } }` sets `{ deletedAt: null, deletedById: null }`; count 0 returns NOT_FOUND. Memberships are never touched.
- `purgePhoto`: `purgePhotos({ ids: [id] })`.
- `emptyTrash`: `purgePhotos({})` and returns `actionOk({ purged, remaining })`.
- Each success revalidates `/dashboard/photos` and `/dashboard/photos/trash`. The cache-tag calls come in 47-11.

**Cron (new)**
- `GET` only. A missing header becomes `""`. Both sides are SHA-256 hashed, then compared with `timingSafeEqual`.
- A request that fails the check gets `401 { error: "Unauthorized" }` with `Cache-Control: no-store`.
- A request that passes runs `purgeExpiredTrash()`, logs `console.info("purge-trash", { purged, failed, remaining })` and returns those counts with no-store.
- `vercel.json` adds `$schema` and one cron: `/api/cron/purge-trash`, `17 6 * * *`.

**env.ts**
- `CRON_SECRET: z.string().trim().min(16).optional()`, with a doc comment. It is not in `REQUIRED_SERVER_ENV`.

**Image proxy**
- The lookup selects `deletedAt`.
- Before the existing auth gate, a trashed photo with no owner session (`getActiveSession` + `actorFromSession(...).role`) gets `404 { error: "Photo not found" }` with no-store. It never gets the placeholder redirect.
- Response headers are `deletedAt ? AUTH_IMAGE_HEADERS : (published ? PUBLIC : AUTH)`.
- A code comment records the accepted residual: a published image the CDN already cached can stay up to 55 minutes after trashing.
- The last TEMPORARY allowlist entry in `soft-delete-filters.test.ts` is removed.

## Verification

| Gate | Result |
|------|--------|
| Baseline (end of 47-08) | 92 files / 1589 tests (per 47-08 SUMMARY) |
| Task 1 RED | 3 files failed (`@/lib/trash` and `@/lib/trash-actions` missing; guard: `src/lib/trash.ts` not found) |
| Task 1 verify (trash, trash-actions, server-only-guard) | 45/45 |
| Task 1 P-GATE | typecheck clean, lint clean, 94 files / 1619 tests |
| Task 2 RED | cron suite failed to import the missing route; env: 2 CRON_SECRET rejection cases failed |
| Task 2 verify (cron-purge-trash, env) + vercel.json node check | 33/33, node check exit 0 |
| Task 2 P-GATE | typecheck clean, lint clean, 95 files / 1641 tests |
| Task 3 RED | 9 of the new trashed-photo cases failed against the old route |
| Task 3 verify (images-auth, image-cache, soft-delete-filters) | 50/50 |
| Task 3 P-GATE | typecheck clean, lint clean, 95 files / 1652 tests |
| Final gate with this SUMMARY present | typecheck clean, lint clean, 95 files / 1652 tests |

Acceptance greps:
- `head -1` gives `import "server-only";` (trash.ts) and `"use server";` (trash-actions.ts)
- `requireRole(["owner"])` in trash-actions.ts: 3
- `console.error` lines in trash.ts containing originalPath: 0
- `timingSafeEqual` in the cron route: 3; `export const dynamic|export async function POST`: 0
- `CRON_SECRET` inside `REQUIRED_SERVER_ENV`: 0
- `deletedAt` in the image route: 4; `TEMPORARY` in soft-delete-filters.test.ts: 0

## Deviations from Plan

**1. [Rule 3 - Blocking] Local CLAUDE.md does not exist; Task 2 step 4 not applied**
- **Found during:** Task 2
- **Issue:** the plan says to add the CRON_SECRET line to the local, untracked CLAUDE.md "Environment Variables" block. No CLAUDE.md exists anywhere in the working tree (it is gitignored and untracked since fa70e50). So the acceptance check `grep -c "CRON_SECRET" CLAUDE.md` cannot pass.
- **Action:** nothing was created or restored. Rebuilding an owner-managed instructions file from an old git revision, or creating a one-line stub, is the owner's call. The line to add when the file is back is: `CRON_SECRET           # Vercel Cron bearer secret for /api/cron/purge-trash (Production only; route fails closed when unset)`. The name is also recorded in `src/lib/env.ts`.
- **Commit:** none

**2. [Rule 2 - Correctness] server-only guard also blocks client imports of `@/lib/trash`**
- **Fix:** the plan added `src/lib/trash.ts` to SERVER_MODULES. Its client-import regex now also lists `trash`, so a client component that imports the purge helper fails the scan.
- **Commit:** 45e4537

**3. [Rule 1 - Efficiency/clarity] The proxy reads the session once for a trashed photo**
- **Fix:** `requiresAuth = !photo.published && !photo.deletedAt`. A trashed, unpublished photo has already passed the stricter owner check, so the second `getActiveSession` is skipped. Behaviour is unchanged for photos that are not trashed.
- **Commit:** d771842

## Deferred Issues

- `deleteImageFiles` (src/lib/images.ts, outside this plan's files) throws `DeleteObjects failed: ${JSON.stringify(realErrors)}`, and the per-object errors include `Key`. The purge log passes `{ id }` as context, as specified, but `errorSummary(err).message` (capped at 200 chars) can still carry an R2 object key when a genuine per-object R2 error occurs. These keys are not secrets (`originals/<album>/<id>.webp`, `derived/<id>-*.webp`), and the HTTP response never includes them. To meet T-47-34's "never R2 keys" in logs too, images.ts should report only the error codes. This is a candidate for a later plan.

## TDD Gate Compliance

The plan prescribes one commit per task (three commits), so there are no separate `test(...)` RED commits. Each RED state was proven by running the new tests before the implementation (see Verification).

## Test flakes

None. Every `bun run test` run exited 0.

## Known Stubs

None. The Trash UI (page, grid, Photos-page link) is plan 47-10. The cache-tag calls in the actions are plan 47-11.

## Threat Flags

None. Mitigated as planned:
- T-47-32: Bearer CRON_SECRET, `timingSafeEqual` over SHA-256 digests, an unset or empty secret rejects everything (tests cover unset, empty, `Bearer `, `Bearer undefined`, missing, wrong, shorter/longer, bare and Basic).
- T-47-33: the cutoff and batch of 100 are server-side; query params are ignored (tested).
- T-47-34: the response and the `console.info` line carry counts only, with no-store. The log context is `{ id }` (see Deferred Issues for the message caveat).
- T-47-35: `requireRole(["owner"])` is the first statement of each action, then `idSchema` (tests cover the call order and the reject path).
- T-47-36: the guarded DB delete runs first, and R2 is touched only on count 1 (tests cover call order and a restore race).
- T-47-37: a trashed photo is a no-store 404 for no session, banned, member and admin; the owner gets private/no-store/noindex. The CDN residual of up to 55 minutes is documented in code.

## User Setup (owner, plan 47-18)

CRON_SECRET: generate a random letters-and-digits value of 32+ characters. Set it in Vercel -> Project -> Settings -> Environment Variables, scope Production only, then redeploy production (a deployment captures env at build). Until then the cron returns 401 (fail closed). After the first scheduled run (06:17 UTC), confirm in Vercel -> Cron Jobs that it returned 2xx (RESEARCH A5: crons do not follow the apex redirect). Claude never generates, reads or stores the value.

## State updates

STATE.md edited by hand (position 9/21, 47-09 decision); `roadmap.update-plan-progress 47` run. DATA-06 stays Pending in REQUIREMENTS.md: 47-10, 47-13, 47-18 and 47-21 still contribute to it.

## Self-Check: PASSED

- FOUND: src/lib/trash.ts, src/lib/trash-actions.ts, src/app/api/cron/purge-trash/route.ts, vercel.json, src/__tests__/lib/trash.test.ts, src/__tests__/lib/trash-actions.test.ts, src/__tests__/api/cron-purge-trash.test.ts
- FOUND: 45e4537, ae03fe1, d771842
- Not satisfied (Deviation 1): `grep -c "CRON_SECRET" CLAUDE.md`, because the local CLAUDE.md is absent
