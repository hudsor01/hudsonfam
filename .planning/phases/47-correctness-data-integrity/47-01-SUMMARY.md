---
phase: 47-correctness-data-integrity
plan: 01
subsystem: database
tags: [prisma, migrations, enums, foreign-keys, soft-delete, docker, rehearsal]
requires: []
provides:
  - "Photo.deletedAt / deletedById soft-delete columns and Photo_deletedAt_idx (M1)"
  - "UserRole / CollectionKind / InviteRole Postgres enums; redundant Photo_uploadedById_idx and InviteToken_token_idx dropped (M2)"
  - "Five user FKs (Photo.uploadedById RESTRICT; Photo.deletedById, Collection.createdById, InviteToken.createdBy, InviteToken.usedById SET NULL) plus the D-20 data fixes (M3)"
  - "InviteToken.consumedAt: explicit invite-consumption marker, backfilled in M3 before any usedById is cleared; app code treats consumedAt (or a non-null usedById) as consumed"
  - "Idempotent memorial/featured surface seed (M4)"
  - "schema.prisma with enums, User back-relations and the soft-delete fields; regenerated client"
affects: [47-03, 47-04, 47-05, 47-06, 47-09, 47-14, 47-15, 47-16, 47-17, 47-19]
tech-stack:
  added: []
  patterns:
    - "Hand-authored migrations: data fixes, then RAISE guards, then DDL, in one migration transaction"
    - "Local Docker PG18 rehearsal with inline DIRECT_DATABASE_URL and a migrate-status host check before each deploy"
key-files:
  created:
    - prisma/migrations/20261214120000_photo_soft_delete/migration.sql
    - prisma/migrations/20261214120100_enums_drop_redundant_indexes/migration.sql
    - prisma/migrations/20261214120200_user_fks_data_fixes/migration.sql
    - prisma/migrations/20261214120300_seed_surface_collections/migration.sql
    - src/__tests__/lib/schema-integrity.test.ts
  modified:
    - prisma/schema.prisma
    - src/__tests__/lib/cover-photo-fk.test.ts
    - src/lib/invite.ts
    - src/lib/auth-hooks.ts
    - src/lib/auth.ts
    - src/__tests__/lib/invite.test.ts
    - src/__tests__/lib/auth-hooks.test.ts
    - src/__tests__/lib/auth-integration.test.ts
    - src/__tests__/lib/auth-oauth-proxy.test.ts
decisions:
  - "Native Postgres enums kept for user.role / Collection.kind / InviteToken.role: the pre-change Prisma client passed all 18 read/write probe ops against the enum columns, so the CHECK-constraint fallback is not needed"
  - "Photo.deletedById gets a SET NULL FK in M3 (audit column; D-03 rule)"
  - "Invite consumption is InviteToken.consumedAt (orchestrator security deviation); usedById null never means unconsumed because the SET NULL FK clears it on user delete. A non-null usedById also still counts as consumed, covering invites finalized by pre-merge production code"
metrics:
  duration: 25min
  completed: 2026-12-14
  tasks: 3
  files: 14
---

# Phase 47 Plan 01: Schema FKs, enums, soft-delete column and surface seed migrations Summary

Four hand-authored migrations (soft-delete columns, in-place enum conversion plus redundant-index drop, user FKs with the D-20 data fixes, idempotent surface seed) and the matching schema.prisma. They were proven on a local Docker Postgres 18.7 for the upgrade, fresh, idempotent-seed and guard-failure paths, with the pre-change and post-change Prisma clients. Production was not contacted.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | (none, by plan) | Local PG18 baseline + fixtures (gitignored scratch) |
| 2 | (folded into Task 3 commit, by plan) | Four migrations authored and rehearsed |
| 3 | 870d0db | `feat(47-01): schema FKs, enums, soft-delete column and surface seed migrations` |
| dev | f976997 | `fix(47-01): record invite consumption in consumedAt before clearing usedById` (M3, schema, static test) |
| dev | 6a26632 | `fix(47-01): treat invites as consumed by consumedAt, never by a missing usedById` (invite.ts, auth-hooks.ts, auth.ts comment, 4 test files) |

## Rehearsal environment

- Image: `postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` (`postgres:18`)
- Server: `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on aarch64-unknown-linux-gnu`; `server_version_num` = `180007`
- Container `hf47-pg`, bound to `127.0.0.1:55432`. Databases: `rehearsal_upgrade`, `rehearsal_fresh`, `rehearsal_guard`
- Host check before every deploy (`bunx prisma migrate status` with the URL inline), all four times:
  `Datasource "db": PostgreSQL database "<db>", schema "public" at "127.0.0.1:55432"`

### Fixture row counts (old shapes, after the 12 pre-phase migrations)

| Table / condition | rehearsal_upgrade | rehearsal_guard |
|---|---|---|
| user | 3 | 3 |
| Photo | 6 | 7 (+ p-orphan) |
| Collection | 4 | 4 |
| CollectionPhoto | 7 | 7 |
| InviteToken | 4 | 4 |
| duplicate (collectionId, sortOrder) groups | 2 | 2 |
| orphan InviteToken.usedById | 2 | 2 |
| orphan Photo.uploadedById | 0 | 1 |

## Rehearsal results

The results below are from the first rehearsal, before the consumedAt deviation. The second rehearsal, after the deviation, is recorded under Deviation 5. It reproduced every result below, plus the consumedAt checks.

### Upgrade path (`rehearsal_upgrade`): PASS
`DIRECT_DATABASE_URL=<local>/rehearsal_upgrade bunx prisma migrate deploy` applied M1..M4 (exit 0). Post-checks:
- `pg_type`: `CollectionKind`, `InviteRole`, `UserRole` present
- `pg_constraint.confdeltype`: `Photo_uploadedById_fkey` = `r`; `Photo_deletedById_fkey`, `Collection_createdById_fkey`, `InviteToken_createdBy_fkey`, `InviteToken_usedById_fkey` = `n`
- `pg_indexes`: `Photo_uploadedById_idx`, `InviteToken_token_idx` absent
- Column types: `user.role` UserRole (nullable), `Collection.kind` CollectionKind default `'album'::"CollectionKind"`, `InviteToken.role` InviteRole default `'member'::"InviteRole"`, `InviteToken.createdBy` text nullable
- InviteToken: it-1 `u-member` (kept), it-2 NULL, it-3 NULL, it-4 NULL
- c-album-1: cp-a1 0, cp-a2 1, cp-a3 2, cp-a4 3; featured: cp-f1 0, cp-f2 1; cp-b1 still 5 (gap without a duplicate left alone)
- Surfaces keep their UUID-shaped ids; no `surface-memorial` / `surface-featured` rows

### Seed idempotence: PASS
M4 piped into psql on `rehearsal_upgrade`: `INSERT 0 0` (run twice, including the plan's verify command).

### Fresh path (`rehearsal_fresh`): PASS
All 16 migrations applied to the empty database. `SELECT id, slug, kind FROM "Collection" ORDER BY slug` returned exactly:
```
surface-featured|featured|surface
surface-memorial|memorial|surface
```
M4 re-run: `INSERT 0 0`.

### Guard path / atomicity (`rehearsal_guard`, RESEARCH A3): PASS (failed as designed)
Deploy exit 1 at M3:
```
Error: P3018
Migration name: 20261214120200_user_fks_data_fixes
Database error code: P0001
ERROR: Photo.uploadedById references missing users; reassign those photos first
```
After the failure: it-2 usedById still `ghost-1`, c-album-1 still has the duplicates (0, 1, 1, 2), so both D-20 data fixes rolled back. There is no `Photo_uploadedById_fkey`, `InviteToken.createdBy` is still NOT NULL, and `_prisma_migrations` shows M1 finished, M2 finished, and M3 not finished and not rolled back. A3 is confirmed: Prisma Migrate runs each migration file atomically on Postgres.

### Old-client compatibility probe (RESEARCH A4): 18/18 PASS
The unchanged `generated/prisma` client (what production runs until the merge) ran against the migrated `rehearsal_upgrade`:

| # | Op | Result | Note |
|---|----|--------|------|
| 1 | collection.create kind "album" | PASS | kind=album |
| 2 | collection.findMany where kind "album" | PASS | 3 rows |
| 3 | collection.count where kind "album" (dashboard/page.tsx) | PASS | count=3 |
| 4 | collectionPhoto.deleteMany where collection.is.kind "album" | PASS | deleted=1 |
| 5 | user.create role "member" (Better Auth adapter write) | PASS | role=member |
| 6 | user.update probe role "admin" (updateUserRole) | PASS | role=admin |
| 7 | user.update probe role "member" (updateUserRole) | PASS | role=member |
| 8 | user.update probe role "owner" (updateUserRole) | PASS | role=owner |
| 9 | user.update probe role "member" (updateUserRole) | PASS | role=member |
| 10 | user.update u-owner role "owner" (auth-hooks promotion) | PASS | role=owner |
| 11 | user.findFirst where role "owner" | PASS | id=u-owner |
| 12 | user.findMany where role in ["admin","member"] | PASS | 2 rows |
| 13 | inviteToken.create role "member" | PASS | role=member |
| 14 | inviteToken.create role "admin" | PASS | role=admin |
| 15 | inviteToken.create role "owner" | PASS | role=owner |
| 16 | photo.findMany (all columns) | PASS | 7 rows, keys=11 |
| 17 | collection.findUnique slug "featured" reading kind | PASS | kind=surface |
| 18 | photo.delete with CollectionPhoto row (cascade) | PASS | membership cascaded |

Every read returned role/kind as a plain string. The STOP rule did not trigger; native enums stand (no CHECK replan).

### Drift check: PASS
`DIRECT_DATABASE_URL=<local>/<db> bunx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`
- `rehearsal_upgrade`: "No difference detected." exit 0
- `rehearsal_fresh`: "No difference detected." exit 0

### New-client probe: 8/8 PASS
| # | Op | Result | Note |
|---|----|--------|------|
| 1 | collection.create kind "album" | PASS | kind=album |
| 2 | collection.findMany where kind "surface" returns the 2 surfaces | PASS | featured,memorial |
| 3 | inviteToken.create createdBy null | PASS | createdBy=null role=member |
| 4 | photo.updateMany sets deletedAt + deletedById on p2 | PASS | count=1 |
| 5 | collectionPhoto.aggregate _max.sortOrder for c-album-1 = 3 | PASS | max=3 |
| 6 | collectionPhoto.findMany photo.deletedAt null excludes p2 | PASS | p1,p3,p4 |
| 7 | user.delete u-member fails P2003 (D-02 Restrict, p6) | PASS | P2003 |
| 8 | user.delete u-norole succeeds and its invite createdBy becomes NULL (D-03 SetNull) | PASS | createdBy=null |

## Gate results (P-GATE)

| Step | Result |
|---|---|
| `bunx vitest run schema-integrity cover-photo-fk` | 2 files, 28 tests passed |
| `bunx prisma validate` | valid |
| `bun run typecheck` | exit 0 |
| `bun run lint` | exit 0 |
| `bun run test` | 82 files, 1388 tests passed (pre-plan baseline 81 files / 1365; +23 in schema-integrity) |
| After Deviation 5: typecheck, lint, test | exit 0, exit 0, 82 files / 1395 tests passed (+7: invite +4, auth-hooks +1, schema-integrity +2) |

No source-code enum fallout: tsc was clean against the regenerated client without changes to `src/` beyond the two tests.

## Teardown

- `docker rm -f -v hf47-pg`: container and its anonymous volume removed (`docker ps -a | grep -c hf47-pg` = 0). The two dangling Docker volumes still present date from 2026-08-15 and predate this plan, so they were left alone. The pulled `postgres:18` image is still in the local image cache.
- `generated/rehearsal` removed from the repo (`test -d` exits 1). Fixtures and probes were moved to the session scratchpad.
- `bunx prisma generate` re-run; `generated/prisma` matches the committed schema.

## Deviations from Plan

**1. [Rule 3 - Blocking] Rehearsal scratch left the repo before P-GATE rather than at teardown**
- **Found during:** Task 3 step 5 (typecheck)
- **Issue:** tsconfig includes `generated/rehearsal/*.ts`. Against the regenerated client, the old-client probe has TS2322 errors: it intentionally passes `string` roles, as production's pre-change code does. That fails `bun run typecheck`.
- **Fix:** step 7's `generated/rehearsal` removal moved before the gate. The probes had already run and their results were recorded. The files went to the session scratchpad instead of being deleted. No committed file changed.
- **Commit:** n/a

**2. [Formatting] `bunx prisma format` normalised column alignment in the edited models**
- The edited models are Photo, Collection, InviteToken and User. The leading blank line at the top of the file was also removed. This is whitespace only and is covered by `prisma validate` and the empty drift diffs.

**3. [TDD note] No separate RED commit**
- The plan specifies one commit for Task 3 (`tdd="true"`), and the migrations and schema were written in Task 2 and step 1, before the static test. The schema-integrity test was therefore written against existing artifacts. The only assertion it inverts from the pre-plan state, the standalone `@@index([uploadedById])`, fails on the pre-plan schema by construction.

**4. [Tooling] gsd-sdk state handlers errored; STATE.md edited by hand**
- `roadmap.update-plan-progress 47` worked (47-01 ticked, progress row 1/21). `state.update-progress` bumped the frontmatter.
- `state.advance-plan` ("Cannot parse Current Plan"), `state.record-metric`, `state.add-decision` and `state.record-session` errored or no-oped against this STATE.md layout.
- Current Position, last_activity and the 47-01 Key Decision were edited by hand.

DATA-04/05/06 are not marked complete in REQUIREMENTS.md. The migrations are unapplied until 47-14..47-17.

**5. [Orchestrator deviation - Security] Explicit `InviteToken.consumedAt` so clearing usedById never re-arms a consumed invite**
- **Found by:** the orchestrator during 47-01 (confirmed). `classifyInvite`, `pendingInviteWhere` and the claim/reclaim `updateMany` all treated `usedById IS NULL` as "not consumed". Two paths therefore re-armed consumed invites:
  - M3's orphan fix `SET "usedById" = NULL`. The 2 production orphans are still unexpired.
  - The new `InviteToken_usedById_fkey ON DELETE SET NULL`, whenever an invite's user is deleted.
- **Fix (M3, commit f976997):**
  - `ALTER TABLE "InviteToken" ADD COLUMN "consumedAt" TIMESTAMP(3)`, then `UPDATE ... SET "consumedAt" = COALESCE("usedAt", CURRENT_TIMESTAMP) WHERE "usedById" IS NOT NULL`. Both run before the orphan UPDATE.
  - The orphan UPDATE now also sets `"expiresAt" = LEAST("expiresAt", CURRENT_TIMESTAMP)`.
  - The FK stays SET NULL (D-03).
  - schema.prisma gains `consumedAt DateTime?`.
  - schema-integrity.test.ts asserts the column, the backfill-before-orphan-UPDATE order, and the orphan expiry.
- **Fix (code, commit 6a26632):**
  - `inviteFinalizeAfter` writes `{ usedById, consumedAt: new Date() }` with where `{ token, consumedAt: null }`.
  - The `inviteGateBefore` claim requires `consumedAt: null` beside the OR, so it applies to both the fresh and the stale-reservation branch.
  - `classifyInvite` returns `used` when `consumedAt` is set.
  - `pendingInviteWhere` adds `consumedAt: null`.
  - The "Only usedById marks an invite as consumed" comment is rewritten, and the auth.ts hook comment is updated.
- **Refinement to the orchestrator's spec (please review):** `usedById: null` is kept beside `consumedAt: null` in the claim where-clause and `pendingInviteWhere`, and `classifyInvite` also returns `used` for a non-null usedById.
  - Production runs the old finalize (usedById only, no consumedAt) from the moment M3 is applied until the merge deploys.
  - Without the extra condition, an invite finalized in that window would have `consumedAt` null and would become reclaimable by the new code once its reservation went stale.
  - Rehearsal proof: it-4 was finalized by the old client and has `consumedAt` NULL. Its `claimable_by_new_code` count is 0.
  - This keeps the rule that a missing usedById never means unconsumed. A present usedById is only an additional consumed signal.
- **Tests:**
  - invite.test.ts: consumedAt set with usedById null (user deleted) classifies as `used`; usedById set without consumedAt classifies as `used`; an orphan-fixed invite (consumed and expired) classifies as `used`, not `expired`; `pendingInviteWhere` excludes consumed invites.
  - auth-hooks.test.ts: the exact claim where-clause; a consumed invite with a deleted user is not reclaimable (INVITE_USED); finalize sets consumedAt.
  - auth-integration and auth-oauth-proxy: finalize call shape updated.
  - RED check: the 8 new or changed assertions fail against the HEAD implementations, and 72/72 pass with the fix.
- **Re-rehearsal (fresh `hf47-pg`, PG 18.7):**
  - The baseline was built with a temporary config pointing at a copy of only the 12 pre-phase migrations, because `prisma/migrations` already held M1-M4.
  - The "old client" was generated from the pre-phase schema (commit 052d126) into a scratch output.
  - Fixture it-5 was added: usedById set, usedAt NULL.
  - Every Prisma call was host-checked at `127.0.0.1:55432`.
  - Upgrade results by row:
    - it-1: `u-member`, consumedAt = usedAt, not expired.
    - it-2 and it-3 (orphans): usedById NULL, consumedAt = usedAt, **expired**.
    - it-4: untouched (consumedAt NULL).
    - it-5: consumedAt set to the migration timestamp (COALESCE).
  - The other upgrade checks were unchanged: enums, FKs r/n/n/n/n, both indexes dropped, renumbering 0-3 / 0-1 / 5, UUID surfaces kept. The M4 re-run printed `INSERT 0 0`.
  - Fresh: `surface-featured` and `surface-memorial` only; the M4 re-run printed `INSERT 0 0`.
  - Guard: the same P3018/P0001 "Photo.uploadedById references missing users; reassign those photos first". After the failure, the `consumedAt` column does **not** exist, it-2 is still `ghost-1` and unexpired, the duplicates are intact, there is no FK, and M3 is unfinished.
  - `prisma migrate diff --exit-code`: exit 0 ("No difference detected") on upgrade and on fresh.
  - Old-client probe: **19/19 PASS**. It adds `inviteToken.update usedById (old finalize, no consumedAt)`. The old client ignores the additive nullable column.
  - New-client probe: **10/10 PASS**. It adds two ops:
    - Deleting the user of a consumed invite leaves usedById NULL and consumedAt kept, and the invite is not pending.
    - The finalize-shaped `updateMany` (where consumedAt null) matches 1 row, then 0 rows on a second call.
  - Teardown: container and volume removed, `generated/rehearsal` moved to the scratchpad, `prisma generate` re-run.

## Known Stubs

None.

## Threat Flags

None. The plan adds no endpoints or auth paths. The committed SQL and tests contain only synthetic identifiers (`surface-memorial`, `surface-featured`) and no hosts, emails or real ids.

## Self-Check: PASSED

- FOUND: the four `prisma/migrations/2026121412*/migration.sql` files, `src/__tests__/lib/schema-integrity.test.ts`
- FOUND: commits 870d0db, f976997, 6a26632
- No production contact: every Prisma CLI call carried an inline `127.0.0.1:55432` URL (host-checked); no Neon MCP call was made
