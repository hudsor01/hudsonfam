---
phase: 44-http-hardening-exposure
plan: 03
subsystem: database
tags: [migration, neon, owner-gate, AUTHZ-08]
requires: [44-02]
provides: ["rateLimit table live in production Neon (shared by previews)"]
affects: [44-05, 44-13]
key-files:
  created: []
  modified: []
metrics:
  tasks: 3
  files_changed: 0
---

# Phase 44 Plan 03: Owner applies rateLimit migration — Summary

The owner applies the 44-02 migration `20261211180000_add_rate_limit` with `npx prisma migrate deploy`. Claude ran SELECT statements only, through Neon MCP `run_sql` (project restless-glade-75250160, default branch). Claude ran no migrate command, no db push and no write SQL.

## Task 1: Pre-apply status (read-only)

Migrations before apply:
- Latest finished migration: `20261211120000_cover_photo_fk_upload_index` (finished, not rolled back)
- Earlier rows: `20261206210000_add_collection_created_by`, `20260626213012_remove_events`, `20260626175856_remove_memorial_legacy`, `20260626021505_drop_albums`. All are finished and none rolled back.
- `SELECT count(*) ... WHERE migration_name = '20261211180000_add_rate_limit'` returned 0.
- `SELECT to_regclass('"rateLimit"')` returned NULL.

The migration SQL shown to the owner is one CREATE TABLE `"rateLimit"` (`id` TEXT PK, `key` TEXT, `count` INTEGER, `lastRequest` BIGINT, all NOT NULL) and one CREATE UNIQUE INDEX `"rateLimit_key_key"`.

## Task 2: Owner apply

Owner apply: the owner ran `npx prisma migrate deploy` from the repo root. The output was "Applying migration `20261211180000_add_rate_limit`", then "All migrations have been successfully applied." (12 migrations found).

## Task 3: Post-apply verification (read-only)

Migrations after apply:
- `to_regclass('"rateLimit"')` returned `"rateLimit"`.
- Columns: `id text NO`, `key text NO`, `count integer NO`, `lastRequest bigint NO`.
- Indexes: `rateLimit_key_key`, `rateLimit_pkey`.
- `_prisma_migrations` row `20261211180000_add_rate_limit` has finished true and rolled_back_at null.

## Deviations

None. Claude ran this plan inline as the orchestrator, because it is an owner-gated checkpoint plan. Claude sent only SELECT statements to Neon.

## Self-Check: PASSED

The table, columns, indexes and finished migration row are confirmed in production. 44-05 can now write `rateLimit.storage = "database"`.
