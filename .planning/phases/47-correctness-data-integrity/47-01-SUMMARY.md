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
decisions:
  - "Native Postgres enums kept for user.role / Collection.kind / InviteToken.role: the pre-change Prisma client passed all 18 read/write probe ops against the enum columns, so the CHECK-constraint fallback is not needed"
  - "Photo.deletedById gets a SET NULL FK in M3 (audit column; D-03 rule)"
metrics:
  duration: 5min
  completed: 2026-12-14
  tasks: 3
  files: 7
---

# Phase 47 Plan 01: Schema FKs, enums, soft-delete column and surface seed migrations Summary

Four hand-authored migrations (soft-delete columns, in-place enum conversion plus redundant-index drop, user FKs with the D-20 data fixes, idempotent surface seed) and the matching schema.prisma. They were proven on a local Docker Postgres 18.7 for the upgrade, fresh, idempotent-seed and guard-failure paths, with the pre-change and post-change Prisma clients. Production was not contacted.

## Commits

| Task | Commit | Description |
|------|--------|-------------|
| 1 | (none, by plan) | Local PG18 baseline + fixtures (gitignored scratch) |
| 2 | (folded into Task 3 commit, by plan) | Four migrations authored and rehearsed |
| 3 | 870d0db | `feat(47-01): schema FKs, enums, soft-delete column and surface seed migrations` |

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

## Known Stubs

None.

## Threat Flags

None. The plan adds no endpoints or auth paths. The committed SQL and tests contain only synthetic identifiers (`surface-memorial`, `surface-featured`) and no hosts, emails or real ids.

## Self-Check: PASSED

- FOUND: the four `prisma/migrations/2026121412*/migration.sql` files, `src/__tests__/lib/schema-integrity.test.ts`
- FOUND: commit 870d0db
- No production contact: every Prisma CLI call carried an inline `127.0.0.1:55432` URL (host-checked); no Neon MCP call was made
