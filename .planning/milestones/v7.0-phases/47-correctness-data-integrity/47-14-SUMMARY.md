---
phase: 47-correctness-data-integrity
plan: 14
subsystem: database
tags: [prisma, migration, production, soft-delete, neon]
requires:
  - "47-01 (migration files and rehearsal)"
  - "47-13 (final code at 82f200f)"
provides:
  - "Production schema: Photo.deletedAt TIMESTAMP(3) NULL, Photo.deletedById TEXT NULL, index Photo_deletedAt_idx"
affects: [47-15, 47-16, 47-17, 47-19]
tech-stack:
  added: []
  patterns:
    - "P-APPLY hold-aside: later migration directories moved to the session scratchpad so exactly one migration is pending at deploy"
key-files:
  created: []
  modified: []
decisions:
  - "Applied on the owner's explicit go for this migration only; M2-M4 each need their own go"
---

# Phase 47 Plan 14: Soft-delete migration applied (1 of 4) Summary

Migration `20261214120000_photo_soft_delete` is live in production. It is additive: two nullable columns and one index on Photo. The code on main ignores them.

## Pre-check (2026-12-14, Neon MCP SELECT only)
P-GATE on 82f200f: install ok, typecheck ok, lint ok, test 101 files / 1798 tests, hermetic build ok (1033/1033).
| Check | Result | Expected | Verdict |
|---|---|---|---|
| user roles | owner 1 | owner 1 | MATCH |
| collection kinds | album 3, surface 2 | album 3, surface 2 | MATCH |
| invite roles | member 2 | member 2 | MATCH |
| orphan Photo.uploadedById | 0 | 0 | MATCH |
| orphan Collection.createdById | 0 | 0 | MATCH |
| orphan InviteToken.createdBy | 0 | 0 | MATCH |
| orphan InviteToken.usedById | 2 | 2 | MATCH |
| duplicate sortOrder groups | 2 | 2 | MATCH |
| memorial/featured | 2 rows, surface, seeded id false | same | MATCH |
| latest migration | 20261211180000_add_rate_limit finished | same | MATCH |
| migrations like 20261214120% | 0 | 0 | MATCH |
| unfinished/rolled-back migrations | 0 | 0 | MATCH |

## Owner go (Task 2)
- Reply: "go" (verbatim), recorded 2026-12-14T22:21:41Z, for 20261214120000_photo_soft_delete only

## Apply (Task 3, P-APPLY)
- Step 0: no held directory left over; 4 migration directories like 20261214120 present
- Step 1: scoped tree clean; branch phase/47-correctness-data-integrity
- Step 2: 3 later migrations held aside; last in prisma/migrations was 20261214120000_photo_soft_delete
- Step 3: `prisma migrate status` listed exactly one pending migration, 20261214120000_photo_soft_delete; localhost count 0; no failed migration
- Step 4: `prisma migrate deploy` exit 0; output applied only 20261214120000_photo_soft_delete
- Step 5: held directories restored; `git status --porcelain -- prisma/migrations` empty; 4 directories present

## Post-check (Neon MCP SELECT only)
| Check | Result | Verdict |
|---|---|---|
| Photo columns | deletedAt timestamp without time zone, deletedById text | MATCH |
| Photo_deletedAt_idx | 1 row | MATCH |
| Photos with deletedAt set | 0 | MATCH |
| _prisma_migrations like 20261214120% | 1 row: 20261214120000_photo_soft_delete, finished, not rolled back | MATCH |
| Production / and /photos | 200, 200 | MATCH |

## Deviations from Plan
None. The plan ran exactly as written.

## Self-Check: PASSED
