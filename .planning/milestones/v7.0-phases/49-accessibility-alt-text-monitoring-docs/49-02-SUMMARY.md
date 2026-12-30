---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 02
subsystem: database
tags: [prisma, migration, schema, alt-text]

requires:
  - phase: 47
    provides: soft-delete and surface-collection migrations (latest 20261214120300)
provides:
  - Photo altText, captionSuggestion, altGeneratedAt, altReviewedAt, altRequestedAt, altAttemptedAt (all nullable)
  - Hand-authored additive migration 20261218120000_photo_alt_text, unapplied
  - Locally regenerated Prisma client carrying the new fields
affects: [49-10, 49-16, alt-text worker plans]

tech-stack:
  added: []
  patterns: ["Additive migration pinned by schema-integrity tests and prisma migrate diff equality"]

key-files:
  created: [prisma/migrations/20261218120000_photo_alt_text/migration.sql]
  modified: [prisma/schema.prisma, src/__tests__/lib/schema-integrity.test.ts]

key-decisions:
  - "Migration column order follows prisma migrate diff output (alphabetical) so it is byte-equal after whitespace normalization"
  - "Migration is applied to production only in 49-16 on the owner's go, before the deploy (D-18 gate 1)"

requirements-completed: [QUAL-09]

duration: 10min
completed: 2026-12-18
---

# Phase 49 Plan 02: Photo alt-text columns Summary

Six nullable alt-text and review-state columns on Photo with a single-statement additive migration, proven equal to `prisma migrate diff` and left unapplied.

## Tasks

1. Tests (RED), schema and migration: commit 5738bb9 (single commit covers both tasks, since Task 2 only adjusted the migration and gated).
2. Diff equality, validate, generate, gate.

## Evidence

- RED (`49-02-red`): 4 new tests failed, 25 existing passed (29 total).
- GREEN: schema-integrity 29/29.
- `prisma migrate diff` (schema to schema, no database): normalized statement equals the committed migration:
  `ALTER TABLE "Photo" ADD COLUMN "altAttemptedAt" TIMESTAMP(3), ADD COLUMN "altGeneratedAt" TIMESTAMP(3), ADD COLUMN "altRequestedAt" TIMESTAMP(3), ADD COLUMN "altReviewedAt" TIMESTAMP(3), ADD COLUMN "altText" TEXT, ADD COLUMN "captionSuggestion" TEXT;`
- `prisma validate` exit 0; `prisma generate` exit 0; generated client contains `altRequestedAt`.
- P-GATE: lint (max-warnings=0) green, typecheck green, tests 112 files / 1836 tests passed.
- No database was contacted; no migrate deploy/dev/db push was run.

## Deviations from Plan

1. [Rule 1 - Bug] The hand-authored column order did not match the diff output (order only). Rewrote the migration in Prisma's order so the equality check passes; semantically identical. A first gate run also failed 1 of my new tests on multi-line whitespace when I briefly pasted Prisma's multi-line output; fixed by keeping the statement on one line.
2. `prisma format` re-aligned whitespace of the whole Photo model (no semantic change), as the plan allowed.

## Known Stubs

None.

## Self-Check: PASSED
