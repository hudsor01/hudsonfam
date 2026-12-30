---
phase: 50-v7-0-audit-tech-debt-cleanup
verified: 2026-12-20T19:30:21Z
status: passed
score: 31/31 must-haves verified (8/8 roadmap scope items, 23/23 CONTEXT decisions)
overrides_applied: 0
re_verification: null
gaps: []
human_verification:
  - test: "WR-01 lock protocol on real Postgres: on a Neon branch (not production), run addPhotoToCollection(P -> album Y) concurrently with removePhotoFromCollection(X, P) where X's cover is P, and two concurrent adds of P into X and Y where Y's cover is P"
    expected: "Each pair serializes on the up-front SELECT ... ORDER BY id FOR UPDATE (no 40P01). If Postgres still aborts one side, the action returns CONCURRENT_CHANGE and its copy, never the generic redacted error. Covers end up cleared and the membership matches the winning action"
    why_human: "Unit tests mock $queryRaw and pin the statement text and call order only; row-lock acquisition order (LockRows above Sort), the enum literal 'album' and the IN-subquery can only be proven against a real database"
  - test: "IN-01 rotated scan against real R2 listing order (only matters once the Photo table exceeds 20,000 originals or 10,000 derived photos)"
    expected: "startKeyAt's Prisma orderBy (originalPath / id, database collation) lands at a key whose StartAfter listing plus the wrap pass covers every key over successive days, as the runbook claims ('every file is checked within a few days')"
    why_human: "S3/R2 lists in UTF-8 byte order while Postgres orders by the database collation; for cuid ids these agree, but for originals/{albumId|unassigned}/{id} keys a non-C collation could order differently. This affects coverage only, never deletion safety, and is unreachable at today's size (57 objects). Needs a real bucket listing to confirm"
  - test: "First production cron run after merge: read the Vercel function log for /api/cron/purge-trash at 06:17 UTC"
    expected: "200 with purge counts and sweep { dryRun: false, aborted: null, complete: true, candidates: 0 (or a small number), deleted equal to candidates, failed: 0, errorCodes: [] }; no 'orphan sweep aborted' or 'delete failures' error lines; no object keys in the log"
    why_human: "Live cron, live R2 and live Neon; the verifier may not call them. The pre-merge dry run (57 scanned, 0 candidates) covered the counting path only, not the production-gated delete path"
---

# Phase 50: v7.0 Audit Tech Debt Cleanup Verification Report

**Phase Goal:** Every code, CI and process item the v7.0 milestone audit left open is fixed at the root or explicitly resolved, so v7.0 closes with no known defects
**Verified:** 2026-12-20T19:30:21Z
**Status:** human_needed
**Re-verification:** No (initial verification)
**Branch / HEAD:** `milestone/v7.0-audit` at aca82cd (unpushed), including the 13 review-fix commits 988cca8..b331532

## Goal Achievement

### Observable Truths: Roadmap scope (contract)

| # | Truth (ROADMAP Phase 50 scope) | Status | Evidence |
|---|---|---|---|
| 1 | 44 WR-02: remove or move clears a cover pointer naming the photo; public album cards never show a non-member cover | VERIFIED | `src/lib/collection-actions.ts:215-224` (remove: lock, delete, `updateMany {id, coverPhotoId} -> null` in one tx); `:161-177` (add to album: other albums' covers cleared, then exclusivity `deleteMany`, same tx). `src/lib/photo-queries.ts:117-128,148-153` (cover used only if published, `deletedAt === null` and `collections.some(m => m.collectionId === a.id)`; otherwise first visible photo). No other `CollectionPhoto` delete path in `src/` (grep); Photo hard delete uses FK `onDelete: SetNull` (`prisma/schema.prisma:69`) |
| 2 | 44 WR-04: `getMenuRecipes` filters bad slugs and caps the list instead of returning nothing | VERIFIED | `src/app/(public)/my-menu/actions.ts:33-36` (`menuSlugsSchema` = `z.array(z.unknown()).max(5000)` at `src/lib/schemas.ts:77`, then `sanitizeMenuSlugs`); `src/lib/menu-limits.ts:15-31` (per-element string, 1..200 chars, dedupe, cap 200) |
| 3 | `addPhotoToCollection` publishes inside the membership transaction, guarded against trashed photos | VERIFIED | `src/lib/collection-actions.ts:152-156` (`tx.photo.updateMany({ where: { id, deletedAt: null } })`, count !== 1 throws `PhotoUnavailableError`), `:184` maps it to `NOT_FOUND`; rollback implied by throwing inside `prisma.$transaction` |
| 4 | `purgePhotos`: a failed R2 cleanup is retried on a later run | VERIFIED | `src/lib/trash.ts:54-72` (guarded row delete first, then 2 attempts); durable fallback `src/lib/r2-sweep.ts` wired from `src/app/api/cron/purge-trash/route.ts:83-116`, daily via `vercel.json` (`17 6 * * *`) |
| 5 | CI lint fails on warnings (`--max-warnings=0`) | VERIFIED | `package.json:13` `"lint": "eslint --max-warnings=0"`; `.github/workflows/ci.yml:71` `run: bun run lint`; pinned by `src/__tests__/lib/package-hygiene.test.ts:141-151`. Verifier ran it: exit 0 |
| 6 | 44 IN-01..IN-07 resolved | VERIFIED | IN-01 `next.config.ts:88-93`; IN-02 `src/lib/env.ts:46-50`; IN-03 `src/lib/env.ts:25`; IN-04 `upload-form.tsx:77-84,237`; IN-05 `src/app/api/photos/route.ts:73-75,100-106`; IN-06 `collection-actions.ts:241-243` + `action-result.ts:58`; IN-07 `src/lib/auth-hooks.ts:294` (see decision table) |
| 7 | Dead code: `ALT_REVIEW_SELECT`; orphan `GET /api/invite/validate`; stale Better Auth version comment | VERIFIED | `ALT_REVIEW_SELECT` absent from `src/` and `scripts/` except a negative test (`alt-text-state.test.ts:96-97`); `src/app/api/invite/` does not exist, permanence guards `src/__tests__/prod-readiness.test.ts:96,152-157`; `src/lib/auth-hooks.ts:145-148` names "the pinned Better Auth version (package.json)" and the parity test |
| 8 | SECURITY.md for phases 41, 42, 44; STATE.md Phase 42 follow-up wording checked against main | VERIFIED | `41-SECURITY.md` (49/49 closed), `42-SECURITY.md` (46/46), `44-SECURITY.md` (54/54), all `status: verified`, commit 32f2f14. `.planning/STATE.md:44` now says 07443bf and 5ad681f "are in main (reachable from the main ref, checked 2026-12-20)". Accepted deviation: the `origin/main` ancestry check was permission-denied for the executor and again for this verifier; recorded as accepted by the caller |

**Score:** 8/8 roadmap truths verified

### CONTEXT decisions D-01..D-23

| ID | Decision | Status | Evidence (current code) |
|---|---|---|---|
| D-01 | Clear `coverPhotoId` wherever membership ends, same tx | VERIFIED | `collection-actions.ts:163-166` (add, other albums), `:220-223` (remove). Audit of other paths: only these two delete `CollectionPhoto` rows; collection delete cascades the collection itself; purge relies on FK SetNull (`trash.ts:14-15`) |
| D-02 | Public cover only if published, not trashed, still a member (selected relation) | VERIFIED | `photo-queries.ts:117-128` selects `published`, `deletedAt`, album `collections`; `:148-153` checks all three |
| D-03 | No data migration | VERIFIED | No migration in `git diff 16895f2..HEAD`; no schema change |
| D-04 | Element-wise slug validation, dedupe, cap 200, raw bound 5000 | VERIFIED | `menu-limits.ts:5-8,24-31`; `schemas.ts:77`; `actions.ts:33-36` |
| D-05 | MenuProvider: slug length <= 200, cap 200, adding past cap does not corrupt state | VERIFIED | `menu-provider.tsx:45-64` (load sanitizes and caps), `:102-109` (add refuses invalid, full or duplicate); `add-to-menu-button.tsx:31-32` toasts `MENU_FULL_MESSAGE`. Review IN-07 adds a once-only trim toast (`menu-provider.tsx:89`) |
| D-06 | Publish inside tx as guarded `updateMany`, count 0 -> rollback + `NOT_FOUND` | VERIFIED | `collection-actions.ts:152-156,184`. WR-01 moved the Collection locks ahead of it (`:140-149`); the guard is unchanged |
| D-07 | R2 orphan sweep: two prefixes, parsed id, no Photo row (trashed incl.), no key reference, age >= 24 h, bounded, counts-only logs, runs from cron after purge | VERIFIED | Prefixes `r2-sweep.ts:36`; anchored regex with restricted class `:58-60`; prefix must equal the listed prefix `:166-167`; 48 h age, undated kept `:38,171-175`; `existingPhotoIds` / `referencedKeys` have no `deletedAt` filter `:302-327`; bounds `:39-43`; module never logs; cron order `route.ts:66-86` |
| D-08 | `purgePhotos` retries `deleteImageFiles` once | VERIFIED | `trash.ts:31,62-71` (`R2_CLEANUP_ATTEMPTS = 2`, row delete stays first `:55-59`) |
| D-09 | Local dry run, counts only, run once against production with owner go | VERIFIED | `scripts/sweep-orphans.ts:29-44` (no options, `dryRun: true` hardcoded, `missingSweepEnv` names only, `errorCode` only on failure). Production run recorded in `50-10-SUMMARY.md:33-52` (57 scanned, 0 candidates, aborted none), run by the orchestrator on the owner's go (accepted) |
| D-10 | `lint` = `eslint --max-warnings=0`, same locally and in CI | VERIFIED | `package.json:13`; `ci.yml:71`; local CLAUDE.md Commands line updated (untracked, `git check-ignore` confirms) |
| D-11 | Placeholder keeps its own CSP under next start/dev | VERIFIED | `next.config.ts:88-93` (enforced CSP source excludes `api/images/placeholder/`); route's own CSP `src/app/api/images/placeholder/[id]/route.ts:22-23`; `next-config.test.ts` (14 tests pass) |
| D-12 | `REQUIRED_SERVER_ENV` derived from schema | VERIFIED | `env.ts:46-50`; only consumers are tests (`env.test.ts:113-135`, `instrumentation.test.ts:4-7`) |
| D-13 | `BETTER_AUTH_SECRET` min 32, owner gate, cite Better Auth behaviour | VERIFIED | `env.ts:25`; citation checked: `node_modules/better-auth` 1.7.30, `dist/context/create-context.mjs:44` only `logger.warn`s below 32. Owner confirmation recorded `50-05-SUMMARY.md:41-43` |
| D-14 | Upload form truncates title to `TEXT_LIMITS.title` | VERIFIED | `upload-form.tsx:77-84` (surrogate-safe cut), used at `:237` |
| D-15 | Route order comment matches code | VERIFIED | `photos/route.ts:73-75,100-106` vs code order `:115-196` (Content-Length, formData, file check, zod parse, collection checks, then size) |
| D-16 | Reorder past 2000 ids -> dedicated code, honest copy; bound unchanged | VERIFIED | `collection-actions.ts:241-243` (after `requireRole`, before any DB read); `photo-limits.ts:6` (2000); `schemas.ts:55`; copy `action-result.ts:58` built from the constant; consumer `sortable-photo-grid.tsx:83` |
| D-17 | Invite-finalize failure logs a sanitized error, not the raw one | VERIFIED (stricter than planned) | `auth-hooks.ts:294` logs `{ code: errorCode(err) }`. Plan 50-06's literal `errorSummary(err)` was replaced by review fix IN-05 (40ead0e) because the Prisma message can carry the invite token; strictly safer, intent kept |
| D-18 | Delete `ALT_REVIEW_SELECT` and test-only uses | VERIFIED | grep: only the negative assertion `alt-text-state.test.ts:96-97` |
| D-19 | Delete `GET /api/invite/validate`, move coverage onto `classifyInvite` | VERIFIED | Route directory gone; `classifyInvite` still drives signup (`src/app/(auth)/signup/page.tsx`, `signup/actions.ts`); `invite.test.ts:62-219` covers none, used (4 variants), fresh and stale reservation, expired, boundary +-1 ms, used-beats-expired, injection token, no extra fields |
| D-20 | Version-free comment in auth-hooks | VERIFIED | `auth-hooks.ts:145-148`. Info: `src/lib/auth-errors.ts:2-3` still names 1.6.12 and 1.7.29 as a historical compatibility note (outside D-20's scope; not stale in meaning) |
| D-21 | SECURITY.md for 41, 42, 44 via gsd-secure-phase | VERIFIED | Three files present, verified, 0 open threats (32f2f14) |
| D-22 | Check 07443bf and 5ad681f in main, correct STATE.md | VERIFIED (accepted deviation) | `STATE.md:44` corrected; both commits exist (`git cat-file`). Ancestry against `origin/main` not runnable under permissions (also denied to this verifier); accepted by the caller as "reachable from the main ref" |
| D-23 | Audit tech_debt entries marked resolved with commit refs; PR carries audit doc and roadmap commit | VERIFIED | `.planning/v7.0-MILESTONE-AUDIT.md` frontmatter: every Phase 50 item prefixed `RESOLVED <sha>`; all 16 cited SHAs resolve to commits. 4f6d0d0 and 6b3f57a are on this branch (`git log main..HEAD`), so the future PR will carry them |

**Score:** 23/23 decisions verified

### Review-fix regression check (988cca8..b331532 vs plan must-haves)

| Plan must-have | Still holds after review fixes? | Evidence |
|---|---|---|
| Sweep deletes only parsed keys under the two prefixes (anchored regex) | Yes | `r2-sweep.ts:58-60,166-170`; IN-01 rotation only changes which keys are listed (`:203-240`), each object still goes through `examine` |
| 48 h age guard; undated objects kept | Yes | `r2-sweep.ts:38,171-175` |
| Trashed rows protect their objects (by id and by key) | Yes | `existingPhotoIds` / `referencedKeys` / `startKeyAt` have no `deletedAt` filter (`:302-354`) |
| Abort on `no_photos` and orphan ratio > 0.5 | Yes | `r2-sweep.ts:243-252`; test "keeps every deletion guard: the orphan ratio still aborts a rotated scan" passes |
| Any list or DB error deletes nothing | Yes | Phase 1 and 2 have no try/catch (`:202-252`); `startKeyAt` failure test passes |
| Deletes only when not `dryRun` and not aborted | Yes | `r2-sweep.ts:255` |
| Real deletes only on production (WR-02) | Yes | `route.ts:85-86` `dryRun: !(VERCEL_ENV === "production")`; tests cover production, preview, development, unset, case-mismatch |
| Purge row delete stays before R2 cleanup | Yes | `trash.ts:55-72` |
| Sweep failure never hides purge counts (200, `sweep: null`) | Yes | `route.ts:114-129`. IN-08 adds: purge failure still runs the sweep and returns 500 `no-store` (`:66-71,118-124`) |
| No object keys in cron/upload/sweep logs or responses | Yes | `route.ts:99-115` (counts, codes); IN-04 `photos/route.ts` save-failure logs `{ photoId, code }`; sweep module never logs |
| Guarded publish + cover clears in the membership tx (50-01) | Yes | WR-01 only prepended the ordered `FOR UPDATE` (`collection-actions.ts:140-149`) and made remove a tx with a lock (`:215-224`) |
| `TOO_MANY_TO_REORDER` copy names the 2,000 limit (50-09) | Yes | `action-result.ts:58` renders "more than 2,000 photos" from `PHOTO_ID_LIST_MAX` |
| Menu bounds (50-02) | Yes | IN-07 only adds a `trimmed` flag; caps unchanged |

### Required Artifacts

| Artifact | Expected | Status | Details |
|---|---|---|---|
| `src/lib/collection-actions.ts` | Cover clears, guarded in-tx publish, lock order, reorder code | VERIFIED | 3 levels; imported by dashboard UI |
| `src/lib/photo-queries.ts` | Membership-checked cover | VERIFIED | consumed by `src/app/(public)/photos/page.tsx:38-51` |
| `src/lib/menu-limits.ts` | Shared bounds | VERIFIED | imported by `actions.ts`, `menu-provider.tsx`, `add-to-menu-button.tsx`, `schemas.ts` |
| `src/lib/r2-sweep.ts` | Sweep core + adapter (374 lines) | VERIFIED | imported by cron route and `scripts/sweep-orphans.ts` |
| `src/app/api/cron/purge-trash/route.ts` | Sweep after purge, prod gate, error logs | VERIFIED | scheduled by `vercel.json` |
| `scripts/sweep-orphans.ts` | Dry-run only entry point | VERIFIED | `dryRun: true` hardcoded, no options |
| `src/lib/trash.ts` | One in-run retry | VERIFIED | used by cron and trash actions |
| `src/lib/env.ts` | Derived required list, min(32) | VERIFIED | `validateServerEnv` called from `src/instrumentation.ts` |
| `next.config.ts` | Placeholder excluded from enforced CSP | VERIFIED | config test passes |
| `src/lib/prisma-errors.ts`, `src/lib/photo-limits.ts` | Conflict mapping, leaf bound | VERIFIED | imported by `collection-actions.ts`, `schemas.ts`, `action-result.ts` |
| `docs/recovery-runbook.md` | Sweep, dry run, disable cron before restore | VERIFIED | lines 36-54, 71-87 |
| `.planning/phases/{41,42,44}-*/*-SECURITY.md` | Threat verification | VERIFIED | 0 open in each |

### Key Link Verification

| From | To | Via | Status |
|---|---|---|---|
| `addPhotoToCollection` | `tx.photo.updateMany` | inside `$transaction`, `{ id, deletedAt: null }` | WIRED (`:152`) |
| `removePhotoFromCollection` | `tx.collection.updateMany` | same tx as `tx.collectionPhoto.delete` | WIRED (`:215-224`) |
| `getMenuRecipes` | `sanitizeMenuSlugs` | import | WIRED (`actions.ts:4,36`) |
| `MenuProvider` | `MENU_MAX_ITEMS`, `isMenuSlug` | import | WIRED (`menu-provider.tsx:12`) |
| cron route | `sweepOrphans(createR2SweepIO(), { dryRun })` | import | WIRED (`route.ts:7,86`) |
| `createR2SweepIO.listPage` | `ListObjectsV2Command` | `getS3Client().send` | WIRED (`r2-sweep.ts:279-287`) |
| `ci.yml` | `scripts.lint` | `run: bun run lint` | WIRED (`ci.yml:71`) |
| `REQUIRED_SERVER_ENV` | `SERVER_ENV_SCHEMA.shape` | `Object.entries().filter(rejects undefined)` | WIRED (`env.ts:46-50`) |
| `reorderCollectionPhoto` | `TOO_MANY_TO_REORDER` | `photoIds.length > PHOTO_ID_LIST_MAX` | WIRED; surfaced via `actionErrorMessage` in `sortable-photo-grid.tsx:83` |
| `signup/page.tsx` | `classifyInvite` | server-side classification | WIRED |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| `/photos` album cards | `coverPhotoId` | `getPublicAlbumCards` Prisma `collection.findMany` with cover relation | Yes | FLOWING |
| `/my-menu` printed recipes | `MenuRecipe[]` | `getRecipeBySlug` per sanitized slug | Yes | FLOWING |
| Cron response `sweep` | counts | `sweepOrphans` over R2 listing and Prisma lookups | Yes (dry run in production: 57 scanned) | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|---|---|---|---|
| Phase 50 suites | `env -i PATH="$PATH" HOME="$HOME" bun --no-env-file x vitest run` (24 named files) | 24 files, 698 tests passed | PASS |
| Full suite | same, no file filter | 133 files, 2341 tests passed | PASS |
| Typecheck | `env -i ... bun --no-env-file x tsc --noEmit` | exit 0 | PASS |
| Lint gate | `env -i ... bun --no-env-file x eslint --max-warnings=0` | exit 0 | PASS |
| Better Auth secret claim | `grep validateSecret node_modules/better-auth/dist/context/create-context.mjs` | 1.7.30 warns only below 32 | PASS |

No live DB, R2 or cron call was made.

### Probe Execution

Not applicable: no `scripts/*/tests/probe-*.sh` declared or present for this phase.

### Requirements Coverage

Phase 50 declares no new requirement IDs (tech debt from the milestone audit). No REQUIREMENTS.md ID maps to Phase 50, so nothing is orphaned.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| (51 non-planning files changed since 16895f2) | - | TBD / FIXME / XXX / TODO / HACK | none found | Only hit is a test constant named `PLACEHOLDER` in `next-config.test.ts` |
| `src/lib/auth-errors.ts` | 2-3 | Names Better Auth 1.6.12 and 1.7.29 | Info | Historical note on why codes are space-free; not in D-20 scope, not misleading |
| `src/components/public/menu-provider.tsx` | 84-87 | `eslint-disable react-hooks/set-state-in-effect` | Info | Pre-existing, justified SSR-safe hydration pattern; lint gate passes |
| `CLAUDE.md` (local, untracked) | 248 | "Current:" line says phases 41-49 complete | Info | Local-only file; plan 50-11's required edits (lint gate, invite route dropped, `r2-sweep` in server-only list) are present |

### Items the audit still lists as open (not gaps)

These remain in `.planning/v7.0-MILESTONE-AUDIT.md` with explicit status and fall outside the Phase 50 roadmap scope (CONTEXT "Out of scope" / deferred): purge-health monitor (deferred), the missing 44 REVIEW-FIX record (bookkeeping; the fixes themselves are confirmed in code), Nyquist partial on six phases, 43 deferred items, eslint 10 / TS 7 re-check, Aikido key rotation and other owner items, and the 26-requirement SUMMARY bookkeeping note. Each is "explicitly resolved" in the goal's sense: named, with a status and an owner or phase.

### Human Verification Required

### 1. WR-01 lock protocol on real Postgres

**Test:** On a Neon branch (never production), run add(P -> album Y) concurrently with remove(X, P) where X's cover is P, and two concurrent adds of P into albums X and Y where Y's cover is P.
**Expected:** Each pair serializes on the up-front `SELECT ... ORDER BY "id" FOR UPDATE`; no deadlock. If Postgres still aborts one side, the action returns `CONCURRENT_CHANGE` with its copy.
**Why human:** Unit tests mock `$queryRaw`; lock order, the enum literal and the subquery only run for real against Postgres.

### 2. IN-01 rotated scan coverage against real R2 ordering

**Test:** Only relevant past 20,000 originals / 10,000 derived photos. Compare `startKeyAt` keys (database collation order) with R2's byte-order listing.
**Expected:** Successive daily windows cover every key, as the runbook states.
**Why human:** Collation versus byte order can differ for `originals/{albumId|unassigned}/{id}` keys under a non-C collation. This affects coverage only, never deletion safety, and cannot happen at today's size (57 objects).

### 3. First production cron run after merge

**Test:** Read the Vercel function log for `/api/cron/purge-trash` after the first 06:17 UTC run on the merged deployment.
**Expected:** 200; `sweep.dryRun: false`, `aborted: null`, `complete: true`, `failed: 0`, `errorCodes: []`; no error-level sweep lines; no keys in logs.
**Why human:** Live cron, R2 and Neon. The pre-merge dry run exercised the counting path only, not the production-gated delete path.

### Gaps Summary

There are no gaps. All 8 roadmap scope items and all 23 CONTEXT decisions hold in the current code at aca82cd, cited to file and line. The 13 review-fix commits tightened plan must-haves and did not undo any. The sweep keeps every safety guard: anchored key regex with prefix match, 48 h age, trashed rows protecting objects by id and key, abort on `no_photos` and on orphan ratio, no deletes on dry run or abort, any read error stopping the run before deletes, and the new production-only delete gate. Two literal plan wordings changed on purpose and are recorded above: D-17 logs `errorCode` (stricter than `errorSummary`), and D-22's ancestry check reads "reachable from the main ref" (permission-denied, accepted). The status is human_needed only because of the three runtime checks listed, which need real Postgres, real R2 at scale and the first live cron run.

---

_Verified: 2026-12-20T19:30:21Z_
_Verifier: Claude (gsd-verifier)_

## Human verification resolved (2026-12-21)

All three items closed in 50-HUMAN-UAT.md: lock order passed on a throwaway Neon branch (old order deadlocked as the control, new order did not); first production cron run passed (dryRun false, 57 scanned, 0 candidates, 0 deleted, no errors, no keys in logs); rotation recorded as not reachable at current size. Status moved from human_needed to passed.
