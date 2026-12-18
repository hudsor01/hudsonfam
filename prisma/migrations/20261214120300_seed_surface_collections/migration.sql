-- Phase 47 (DATA-05, D-16): idempotent seed of the memorial and featured surface collections.
-- Hand-authored; applied by the owner's go in plan 47-17 with `bunx prisma migrate deploy`, never automatically.
-- Must sort after 20261214120100 (the CollectionKind enum). ON CONFLICT ("slug") leaves existing rows untouched, so a database that
-- already holds both surfaces (under any id) inserts 0 rows; code always finds surfaces by slug, never by id.
-- PRE-CHECK (read-only; informational, shows which surface rows already exist):
-- SELECT id, slug, kind, title FROM "Collection" WHERE slug IN ('memorial', 'featured');

-- Seed
INSERT INTO "Collection" ("id", "slug", "title", "kind", "createdAt") VALUES
  ('surface-memorial', 'memorial', 'Memorial', 'surface'::"CollectionKind", CURRENT_TIMESTAMP),
  ('surface-featured', 'featured', 'Featured', 'surface'::"CollectionKind", CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;
