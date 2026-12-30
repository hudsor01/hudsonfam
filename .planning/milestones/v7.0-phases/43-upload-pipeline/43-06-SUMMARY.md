---
phase: 43-upload-pipeline
plan: 06
status: complete
requirements-completed: []
key-files:
  created: []
  modified: []
completed: 2026-12-11
---

# 43-06 SUMMARY: owner-applied cover FK migration

The production database now has the `Collection.coverPhotoId` foreign key (ON DELETE SET NULL) and both new indexes. The owner applied the migration and Claude verified it read-only. The FK is live before the 43-11 preview UAT.

All Claude database access in this plan is read-only SELECT via Neon MCP `run_sql` (project restless-glade-75250160, default branch, production database shared by previews). Claude ran no `prisma migrate` subcommand, no `db push` and no write SQL.

## Task 1: pre-check (2026-12-11)

Pre-check dangling covers: 0 rows

```sql
SELECT c."id", c."coverPhotoId" FROM "Collection" c LEFT JOIN "Photo" p ON p."id" = c."coverPhotoId" WHERE c."coverPhotoId" IS NOT NULL AND p."id" IS NULL;
-- 0 rows
```

No data fix is needed.

Migrations before apply: the latest finished migration is `20261206210000_add_collection_created_by` (finished 2026-12-07T15:40:30Z, rolled_back_at null). `20261211120000_cover_photo_fk_upload_index` has 0 rows, so it is pending.

```sql
SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at DESC LIMIT 5;
-- 20261206210000_add_collection_created_by | 2026-12-07T15:40:30.883Z | null
-- 20260626213012_remove_events             | 2026-06-26T21:44:58.251Z | null
-- 20260626175856_remove_memorial_legacy    | 2026-06-26T20:40:25.977Z | null
-- 20260626021505_drop_albums               | 2026-06-26T03:28:27.545Z | null
-- 20260625190009_add_collections           | 2026-06-25T19:28:38.598Z | null
SELECT count(*) FROM "_prisma_migrations" WHERE migration_name = '20261211120000_cover_photo_fk_upload_index';
-- 0
```

## Task 2: owner apply

Owner apply: the owner ran `npx prisma migrate deploy` from the repo root on the main checkout. Its output ended "Applying migration `20261211120000_cover_photo_fk_upload_index` ... All migrations have been successfully applied." (The connection host is omitted here because the repo is public.)

No data fix was needed (pre-check returned 0 rows).

## Task 3: post-apply verification (read-only)

```sql
SELECT conname, confdeltype, confupdtype FROM pg_constraint WHERE conname = 'Collection_coverPhotoId_fkey';
-- Collection_coverPhotoId_fkey | n | c        (n = SET NULL on delete, c = CASCADE on update)
SELECT indexname FROM pg_indexes WHERE indexname IN ('Photo_uploadedById_createdAt_idx', 'Collection_coverPhotoId_idx');
-- Collection_coverPhotoId_idx
-- Photo_uploadedById_createdAt_idx
```

Migrations after apply: `20261211120000_cover_photo_fk_upload_index` has finished_at 2026-12-11T15:53:51Z, finished = true and rolled_back_at null (count 1). The previous head is `20261206210000_add_collection_created_by`.

## Deviations

None. Claude ran this checkpoint plan inline (not through an executor agent) because it is an interactive owner gate. No files changed other than this SUMMARY.

## Self-Check: PASSED
