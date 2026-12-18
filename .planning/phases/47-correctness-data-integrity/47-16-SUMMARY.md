---
phase: 47-correctness-data-integrity
plan: 16
subsystem: database
tags: [prisma, migration, production, foreign-keys, data-fix, neon]
requires:
  - "47-15 (M2 live)"
provides:
  - "Production schema: InviteToken.consumedAt; InviteToken.createdBy nullable; FKs Photo_uploadedById_fkey (RESTRICT) and Photo_deletedById_fkey, Collection_createdById_fkey, InviteToken_createdBy_fkey, InviteToken_usedById_fkey (SET NULL), all ON UPDATE CASCADE"
  - "Production data: 2 orphan invites marked consumed, usedById cleared and expired; featured positions renumbered 0..8 in the same order"
affects: [47-17, 47-19, 47-21]
tech-stack:
  added: []
  patterns:
    - "P-APPLY hold-aside (as 47-14)"
key-files:
  created: []
  modified: []
decisions:
  - "Applied on the owner's explicit go for this migration only; M4 needs its own go"
  - "Main's pre-merge upload code can still create duplicate positions until the merge; 47-21 re-checks the duplicate-group count after the merge"
---

# Phase 47 Plan 16: User FK and data-fix migration applied (3 of 4) Summary

Migration `20261214120200_user_fks_data_fixes` is live in production. References to users are now enforced. The two invites whose user no longer exists are consumed and expired. The featured collection has unique positions again, in the same visual order.

## Pre-apply preview (2026-12-14, Neon MCP SELECT only)
| Check | Result | Expected | Verdict |
|---|---|---|---|
| orphan InviteToken.usedById | 2 (both unexpired; 2 consumed invites in total) | 2 | MATCH |
| guard: orphan Photo.uploadedById | 0 | 0 | MATCH |
| guard: orphan Photo.deletedById | 0 | 0 | MATCH |
| guard: orphan Collection.createdById | 0 | 0 | MATCH |
| guard: orphan InviteToken.createdBy | 0 | 0 | MATCH |
| duplicate (collectionId, sortOrder) groups | 2, both in one collection | 2 | MATCH |
| renumber preview | surface `featured`: 7 of 9 rows change position; no other collection touched | - | recorded |
| baseline counts | photos 19, collections 5, memberships 14, invites 2, users 1 | - | recorded |
| _prisma_migrations like 20261214120% | M1, M2 finished only | same | MATCH |

## Owner go (Task 2)
- Reply: "yes" (verbatim, to "Apply migration 20261214120200_user_fks_data_fixes to the production database now?"), recorded 2026-12-15T00:53:37Z, for 20261214120200_user_fks_data_fixes only

## Apply (Task 3, P-APPLY)
- Step 0: no held directory left over; 4 migration directories like 20261214120 present
- Step 1: scoped tree clean; branch phase/47-correctness-data-integrity
- Step 2: 1 later migration held aside; last in prisma/migrations was 20261214120200_user_fks_data_fixes
- Step 3: `prisma migrate status` listed exactly one pending migration, 20261214120200_user_fks_data_fixes; localhost count 0; no failed migration
- Step 4: `prisma migrate deploy` exit 0; output applied only 20261214120200_user_fks_data_fixes
- Step 5: held directory restored; `git status --porcelain -- prisma/migrations` empty; 4 directories present

## Post-check (Neon MCP SELECT only)
| Check | Result | Verdict |
|---|---|---|
| Foreign keys | Photo_uploadedById_fkey r/c; Photo_deletedById_fkey, Collection_createdById_fkey, InviteToken_createdBy_fkey, InviteToken_usedById_fkey n/c | MATCH |
| InviteToken.createdBy nullable (public) | YES | MATCH |
| orphan InviteToken.usedById | 0 | MATCH |
| duplicate (collectionId, sortOrder) groups | 0 | MATCH |
| invites with consumedAt set | 2 of 2; pending invites 0 | MATCH |
| featured positions | 9 rows, 0..8, 9 distinct | MATCH |
| other collections | 4 collections with 1-2 rows each, distinct positions, untouched | MATCH |
| baseline counts | photos 19, collections 5, memberships 14, invites 2, users 1 (identical to preview) | MATCH |
| _prisma_migrations like 20261214120% | M1, M2, M3 finished, none rolled back | MATCH |
| Production /, /photos, /login | 200, 200, 200 | MATCH |

## Deviations from Plan
**1. [Go wording] The owner replied "yes" to the named question instead of "go"**
- The checkpoint question named this migration and its target. The reply "yes" was recorded verbatim as the go for this migration only.

**2. [Privacy] Album slugs other than the two surfaces are not recorded**
- Some album slugs contain family names and an address fragment. Because the repo is public, the SUMMARY records only counts for those albums.

## Self-Check: PASSED
