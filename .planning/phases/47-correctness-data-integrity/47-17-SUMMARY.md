---
phase: 47-correctness-data-integrity
plan: 17
subsystem: database
tags: [prisma, migration, production, seed, drift-check, neon]
requires:
  - "47-16 (M3 live)"
provides:
  - "All four Phase 47 migrations live in production; production schema matches prisma/schema.prisma (migrate diff exit 0)"
affects: [47-18, 47-19, 47-21]
tech-stack:
  added: []
  patterns:
    - "P-APPLY with nothing held aside (last migration); read-only migrate diff drift check after the final apply"
key-files:
  created: []
  modified: []
decisions:
  - "Applied on the owner's explicit go for this migration only; the seed inserted nothing in production (both surfaces already existed)"
---

# Phase 47 Plan 17: Surface seed applied; production schema matches (4 of 4) Summary

Migration `20261214120300_seed_surface_collections` is live in production. Both surfaces already existed, so it inserted nothing. All four Phase 47 migrations are finished, and production has no drift from `prisma/schema.prisma`.

## Pre-apply re-check (2026-12-15, Neon MCP SELECT only)
| Check | Result | Expected | Verdict |
|---|---|---|---|
| surfaces | featured and memorial, kind surface, seeded_id false | same | MATCH |
| Collection count (baseline) | 5 | - | recorded |
| _prisma_migrations like 20261214120% | M1, M2, M3 finished, not rolled back | same | MATCH |
| unfinished or rolled-back migrations overall | 0 | 0 | MATCH |

## Owner go (Task 2)
- Reply: "yes" (verbatim, to "Apply migration 20261214120300_seed_surface_collections to the production database now, followed by the read-only drift check?"), recorded 2026-12-15T01:21:29Z, for 20261214120300_seed_surface_collections only

## Apply (Task 3, P-APPLY)
- Step 0: no held directory left over; 4 migration directories like 20261214120 present
- Step 1: scoped tree clean; branch phase/47-correctness-data-integrity
- Step 2: nothing held aside (last migration); last in prisma/migrations was 20261214120300_seed_surface_collections
- Step 3: `prisma migrate status` listed exactly one pending migration, 20261214120300_seed_surface_collections; localhost count 0; no failed migration
- Step 4: `prisma migrate deploy` exit 0; output applied only 20261214120300_seed_surface_collections
- Step 5: empty hold directory removed; `git status --porcelain -- prisma/migrations` empty; 4 directories present

## Post-check (Neon MCP SELECT only)
| Check | Result | Verdict |
|---|---|---|
| surfaces | featured and memorial, kind surface, seeded_id false (identical to pre-apply; nothing inserted) | MATCH |
| Collection count | 5 (equals baseline) | MATCH |
| _prisma_migrations like 20261214120% | 4 rows, all finished, none rolled back | MATCH |
| unfinished or rolled-back migrations overall | 0 | MATCH |
| Drift check `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` | exit 0, "No difference detected." | MATCH |
| Production /, /photos, /richard-hudson-sr | 200, 200, 200 | MATCH |

## Deviations from Plan
**1. [Go wording] The owner replied "yes" to the named question instead of "go"**
- The checkpoint question named this migration, its target and the drift check. The reply "yes" was recorded verbatim as the go for this migration only.

## Self-Check: PASSED
