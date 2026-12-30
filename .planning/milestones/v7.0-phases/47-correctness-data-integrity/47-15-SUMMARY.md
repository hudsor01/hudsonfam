---
phase: 47-correctness-data-integrity
plan: 15
subsystem: database
tags: [prisma, migration, production, enums, indexes, neon]
requires:
  - "47-14 (M1 live)"
provides:
  - "Production schema: enums UserRole / CollectionKind / InviteRole on public.user.role, Collection.kind, InviteToken.role; Photo_uploadedById_idx and InviteToken_token_idx dropped"
affects: [47-16, 47-17, 47-19]
tech-stack:
  added: []
  patterns:
    - "P-APPLY hold-aside (as 47-14)"
key-files:
  created: []
  modified: []
decisions:
  - "Applied on the owner's explicit go for this migration only; M3 and M4 each need their own go"
  - "Post-check queries on information_schema must filter table_schema = 'public': the Neon-managed neon_auth schema also has a user.role column (text), which these migrations never touch"
---

# Phase 47 Plan 15: Enum migration applied (2 of 4) Summary

Migration `20261214120100_enums_drop_redundant_indexes` is live in production. Roles and collection kinds are now Postgres enums, and the two redundant indexes are gone. No data changed.

## Pre-apply re-check (2026-12-14, Neon MCP SELECT only)
| Check | Result | Expected | Verdict |
|---|---|---|---|
| user.role outside enum | 0 | 0 | MATCH |
| Collection.kind outside enum | 0 | 0 | MATCH |
| InviteToken.role outside enum | 0 | 0 | MATCH |
| _prisma_migrations like 20261214120% | only 20261214120000_photo_soft_delete, finished | same | MATCH |

## 47-01 old-client probe (quoted)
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
Re-run after Deviation 5 (consumedAt): 19/19 PASS (adds inviteToken.update usedById, old finalize, no consumedAt).

## Owner go (Task 2)
- Reply: "yes" (verbatim, to "Apply migration 20261214120100_enums_drop_redundant_indexes to the production database now?"), recorded 2026-12-14T22:43:09Z, for 20261214120100_enums_drop_redundant_indexes only

## Apply (Task 3, P-APPLY)
- Step 0: no held directory left over; 4 migration directories like 20261214120 present
- Step 1: scoped tree clean; branch phase/47-correctness-data-integrity
- Step 2: 2 later migrations held aside; last in prisma/migrations was 20261214120100_enums_drop_redundant_indexes
- Step 3: `prisma migrate status` listed exactly one pending migration, 20261214120100_enums_drop_redundant_indexes; localhost count 0; no failed migration
- Step 4: `prisma migrate deploy` exit 0; output applied only 20261214120100_enums_drop_redundant_indexes
- Step 5: held directories restored; `git status --porcelain -- prisma/migrations` empty; 4 directories present

## Post-check (Neon MCP SELECT only)
| Check | Result | Verdict |
|---|---|---|
| Column types | public.user.role UserRole (no default); Collection.kind CollectionKind default 'album'::"CollectionKind"; InviteToken.role InviteRole default 'member'::"InviteRole" | MATCH |
| Enum labels | UserRole {owner,admin,member}; CollectionKind {album,surface}; InviteRole {member,admin,owner} | MATCH |
| Redundant indexes left | 0 | MATCH |
| Group-by counts | owner 1; album 3, surface 2; member 2 (identical to 47-14) | MATCH |
| _prisma_migrations like 20261214120% | M1 and M2, both finished, not rolled back | MATCH |
| Production /, /photos, /login | 200, 200, 200 | MATCH |

## Deviations from Plan
**1. [Query scope] The column-type post-check returned a fourth row**
- The plan's `information_schema.columns` query has no schema filter. It also returned `neon_auth.user.role` (text), a table in the Neon-managed `neon_auth` schema.
- Re-queried with `table_schema` shown: `public.user.role` is `UserRole`. No change was needed.

**2. [Go wording] The owner replied "yes" to the named question instead of "go"**
- The checkpoint question named this migration and its target. The reply "yes" was recorded verbatim as the go for this migration only.

## Self-Check: PASSED
