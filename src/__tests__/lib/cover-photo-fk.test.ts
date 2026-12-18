// @vitest-environment node
// UPL-05 / D-10: static guard for the Collection.coverPhotoId FK (SET NULL) and upload-count indexes.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const schema = readFileSync(join(root, 'prisma/schema.prisma'), 'utf8');
const migration = readFileSync(
  join(
    root,
    'prisma/migrations/20261211120000_cover_photo_fk_upload_index/migration.sql',
  ),
  'utf8',
);

const sqlLines = migration
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l !== '' && !l.startsWith('--'));

describe('cover photo FK schema', () => {
  it('declares Collection.coverPhoto with onDelete SetNull', () => {
    expect(schema).toMatch(
      /coverPhoto\s+Photo\?\s+@relation\("CollectionCover", fields: \[coverPhotoId\], references: \[id\], onDelete: SetNull\)/,
    );
  });

  it('declares the inverse relation and both indexes', () => {
    expect(schema).toMatch(/coverOf\s+Collection\[\]\s+@relation\("CollectionCover"\)/);
    expect(schema).toContain('@@index([uploadedById, createdAt])');
    expect(schema).toContain('@@index([coverPhotoId])');
    // 43 IN-03 closed in Phase 47 (DATA-04): the standalone uploadedById index was a redundant
    // prefix of the composite above and is dropped by 20261214120100_enums_drop_redundant_indexes.
    expect(schema).not.toContain('@@index([uploadedById])');
  });
});

describe('cover photo FK migration', () => {
  it('contains exactly the three verified statements', () => {
    expect(sqlLines).toEqual([
      'CREATE INDEX "Photo_uploadedById_createdAt_idx" ON "Photo"("uploadedById", "createdAt");',
      'CREATE INDEX "Collection_coverPhotoId_idx" ON "Collection"("coverPhotoId");',
      'ALTER TABLE "Collection" ADD CONSTRAINT "Collection_coverPhotoId_fkey" FOREIGN KEY ("coverPhotoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;',
    ]);
  });

  it('documents the dangling-cover pre-check', () => {
    expect(migration).toContain('LEFT JOIN "Photo"');
  });

  it('has no destructive statements and only alters Collection', () => {
    for (const l of sqlLines) {
      expect(l).not.toMatch(/^(drop|update|delete|truncate)\s/i);
    }
    const alters = sqlLines.filter((l) => /^ALTER TABLE/i.test(l));
    for (const a of alters) expect(a).toMatch(/^ALTER TABLE "Collection"/);
  });
});
