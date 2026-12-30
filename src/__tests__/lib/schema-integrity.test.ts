// @vitest-environment node
// DATA-04 / DATA-05 / DATA-06: static guard for the Phase 47 schema (user FKs, enums, soft-delete column)
// and the four hand-authored migrations that produce it.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const migrationsDir = join(root, 'prisma/migrations');
const schema = readFileSync(join(root, 'prisma/schema.prisma'), 'utf8');

const M1 = '20261214120000_photo_soft_delete';
const M2 = '20261214120100_enums_drop_redundant_indexes';
const M3 = '20261214120200_user_fks_data_fixes';
const M4 = '20261214120300_seed_surface_collections';

function readMigration(name: string): string {
  return readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8');
}

/** Migration SQL with `--` comment lines and blank lines removed. */
function stripComments(sql: string): string {
  return sql
    .split('\n')
    .filter((l) => l.trim() !== '' && !l.trim().startsWith('--'))
    .join('\n');
}

const sql = {
  m1: stripComments(readMigration(M1)),
  m2: stripComments(readMigration(M2)),
  m3: stripComments(readMigration(M3)),
  m4: stripComments(readMigration(M4)),
};

/** Body of one `model X { ... }` or `enum X { ... }` block. */
function block(kind: 'model' | 'enum', name: string): string {
  const m = schema.match(new RegExp(`${kind} ${name} \\{([\\s\\S]*?)\\n\\}`));
  if (!m) throw new Error(`${kind} ${name} not found`);
  return m[1];
}

function enumValues(name: string): string[] {
  return block('enum', name)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('//'));
}

describe('DATA-04 schema: enums', () => {
  it('declares the three enums with the exact value order the migration creates', () => {
    expect(enumValues('UserRole')).toEqual(['owner', 'admin', 'member']);
    expect(enumValues('CollectionKind')).toEqual(['album', 'surface']);
    expect(enumValues('InviteRole')).toEqual(['member', 'admin', 'owner']);
  });

  it('types user.role, Collection.kind and InviteToken.role as those enums', () => {
    expect(block('model', 'User')).toMatch(/\brole\s+UserRole\?\s/);
    expect(block('model', 'Collection')).toMatch(/\bkind\s+CollectionKind\s+@default\(album\)/);
    expect(block('model', 'InviteToken')).toMatch(/\brole\s+InviteRole\s+@default\(member\)/);
  });
});

describe('DATA-04 schema: user foreign keys', () => {
  it('Photo.uploadedBy restricts user deletion (D-02)', () => {
    expect(block('model', 'Photo')).toMatch(
      /uploadedBy\s+User\s+@relation\("PhotoUploadedBy", fields: \[uploadedById\], references: \[id\], onDelete: Restrict\)/,
    );
  });

  it('the other user references set NULL on user deletion (D-03)', () => {
    expect(block('model', 'Photo')).toMatch(
      /deletedBy\s+User\?\s+@relation\("PhotoDeletedBy", fields: \[deletedById\], references: \[id\], onDelete: SetNull\)/,
    );
    expect(block('model', 'Collection')).toMatch(
      /createdBy\s+User\?\s+@relation\("CollectionCreatedBy", fields: \[createdById\], references: \[id\], onDelete: SetNull\)/,
    );
    expect(block('model', 'InviteToken')).toMatch(
      /creator\s+User\?\s+@relation\("InviteCreatedBy", fields: \[createdBy\], references: \[id\], onDelete: SetNull\)/,
    );
    expect(block('model', 'InviteToken')).toMatch(
      /usedBy\s+User\?\s+@relation\("InviteUsedBy", fields: \[usedById\], references: \[id\], onDelete: SetNull\)/,
    );
  });

  it('InviteToken.createdBy is nullable so SetNull can apply', () => {
    expect(block('model', 'InviteToken')).toMatch(/\bcreatedBy\s+String\?\s/);
  });

  it('InviteToken has an explicit consumedAt marker, so SetNull on usedById never re-arms an invite', () => {
    expect(block('model', 'InviteToken')).toMatch(/\bconsumedAt\s+DateTime\?/);
  });

  it('User declares the five back-relations', () => {
    const user = block('model', 'User');
    expect(user).toMatch(/uploadedPhotos\s+Photo\[\]\s+@relation\("PhotoUploadedBy"\)/);
    expect(user).toMatch(/deletedPhotos\s+Photo\[\]\s+@relation\("PhotoDeletedBy"\)/);
    expect(user).toMatch(/createdCollections\s+Collection\[\]\s+@relation\("CollectionCreatedBy"\)/);
    expect(user).toMatch(/createdInvites\s+InviteToken\[\]\s+@relation\("InviteCreatedBy"\)/);
    expect(user).toMatch(/usedInvites\s+InviteToken\[\]\s+@relation\("InviteUsedBy"\)/);
  });

  it('drops the redundant indexes (43 IN-03)', () => {
    expect(schema).not.toContain('@@index([uploadedById])');
    expect(schema).not.toContain('@@index([token])');
    expect(schema).toContain('@@index([uploadedById, createdAt])');
  });
});

describe('DATA-06 schema: soft-delete column', () => {
  it('Photo has nullable deletedAt/deletedById and a deletedAt index', () => {
    const photo = block('model', 'Photo');
    expect(photo).toMatch(/\bdeletedAt\s+DateTime\?/);
    expect(photo).toMatch(/\bdeletedById\s+String\?/);
    expect(photo).toContain('@@index([deletedAt])');
  });
});

describe('DATA-04 / DATA-05 migrations: order and safety', () => {
  it('the four migrations exist and sort, in order, after 20261211180000_add_rate_limit', () => {
    const names = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    const i = names.indexOf('20261211180000_add_rate_limit');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(names.slice(i + 1, i + 5)).toEqual([M1, M2, M3, M4]);
  });

  it('no migration drops a column', () => {
    for (const s of Object.values(sql)) expect(s).not.toMatch(/DROP\s+COLUMN/i);
  });

  it('M1 adds the soft-delete columns and index', () => {
    expect(sql.m1).toContain(
      'ALTER TABLE "Photo" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "deletedById" TEXT;',
    );
    expect(sql.m1).toContain('CREATE INDEX "Photo_deletedAt_idx" ON "Photo"("deletedAt");');
  });
});

describe('DATA-04 migration M2: enums and redundant indexes', () => {
  it('guards each column with RAISE EXCEPTION before converting', () => {
    expect(sql.m2.match(/RAISE EXCEPTION/g)).toHaveLength(3);
    expect(sql.m2.indexOf('RAISE EXCEPTION')).toBeLessThan(sql.m2.indexOf('CREATE TYPE'));
  });

  it('creates the enums with the same value order as schema.prisma', () => {
    expect(sql.m2).toContain(`CREATE TYPE "UserRole" AS ENUM ('owner', 'admin', 'member');`);
    expect(sql.m2).toContain(`CREATE TYPE "CollectionKind" AS ENUM ('album', 'surface');`);
    expect(sql.m2).toContain(`CREATE TYPE "InviteRole" AS ENUM ('member', 'admin', 'owner');`);
  });

  it('converts the three columns in place with ALTER COLUMN ... TYPE ... USING', () => {
    const conversions = sql.m2.match(/ALTER COLUMN "\w+" TYPE "\w+" USING \(/g) ?? [];
    expect(conversions).toHaveLength(3);
    expect(sql.m2).toContain(
      'ALTER TABLE "user" ALTER COLUMN "role" TYPE "UserRole" USING ("role"::text::"UserRole");',
    );
    expect(sql.m2).toContain(
      'ALTER TABLE "Collection" ALTER COLUMN "kind" TYPE "CollectionKind" USING ("kind"::text::"CollectionKind");',
    );
    expect(sql.m2).toContain(
      'ALTER TABLE "InviteToken" ALTER COLUMN "role" TYPE "InviteRole" USING ("role"::text::"InviteRole");',
    );
  });

  it('never rewrites data (guards abort instead)', () => {
    expect(sql.m2).not.toMatch(/^\s*(UPDATE|DELETE|TRUNCATE)\s/im);
  });

  it('drops the two redundant indexes', () => {
    expect(sql.m2).toContain('DROP INDEX "Photo_uploadedById_idx";');
    expect(sql.m2).toContain('DROP INDEX "InviteToken_token_idx";');
  });
});

describe('DATA-04 migration M3: D-20 data fixes and user FKs', () => {
  const addConsumed = 'ALTER TABLE "InviteToken" ADD COLUMN "consumedAt" TIMESTAMP(3);';
  const backfill =
    'UPDATE "InviteToken" SET "consumedAt" = COALESCE("usedAt", CURRENT_TIMESTAMP) WHERE "usedById" IS NOT NULL;';
  const orphanFix = 'UPDATE "InviteToken" i SET "usedById" = NULL, "expiresAt" = LEAST(i."expiresAt", CURRENT_TIMESTAMP)';

  it('adds InviteToken.consumedAt and backfills it from every finalized invite before any usedById is cleared', () => {
    expect(sql.m3).toContain(addConsumed);
    expect(sql.m3).toContain(backfill);
    expect(sql.m3.indexOf(addConsumed)).toBeLessThan(sql.m3.indexOf(backfill));
    expect(sql.m3.indexOf(backfill)).toBeLessThan(sql.m3.indexOf(orphanFix));
    // Nothing else nulls usedById ahead of the backfill.
    expect(sql.m3.indexOf('"usedById" = NULL')).toBeGreaterThan(sql.m3.indexOf(backfill));
  });

  it('sets orphan InviteToken.usedById values to NULL and expires those invites', () => {
    expect(sql.m3).toContain(orphanFix);
    expect(sql.m3).toMatch(/NOT EXISTS \(SELECT 1 FROM "user" u WHERE u\."id" = i\."usedById"\)/);
  });

  it('renumbers sortOrder only in collections with duplicate positions, keeping (sortOrder, id) order', () => {
    expect(sql.m3).toContain('UPDATE "CollectionPhoto" cp SET "sortOrder" = r.rn - 1');
    expect(sql.m3).toContain('PARTITION BY "collectionId" ORDER BY "sortOrder", "id"');
    expect(sql.m3).toContain('HAVING count(*) > 1');
  });

  it('runs data fixes before guards and guards before constraints', () => {
    const fix = sql.m3.indexOf('UPDATE "InviteToken" i SET "usedById" = NULL');
    const guard = sql.m3.indexOf('RAISE EXCEPTION');
    const fk = sql.m3.indexOf('ADD CONSTRAINT');
    expect(fix).toBeGreaterThanOrEqual(0);
    expect(fix).toBeLessThan(guard);
    expect(guard).toBeLessThan(fk);
  });

  it('makes InviteToken.createdBy nullable', () => {
    expect(sql.m3).toContain('ALTER TABLE "InviteToken" ALTER COLUMN "createdBy" DROP NOT NULL;');
  });

  it('adds exactly five user FKs with the expected ON DELETE', () => {
    expect(sql.m3.match(/ADD CONSTRAINT/g)).toHaveLength(5);
    const fk = (table: string, name: string, col: string, action: string) =>
      `ALTER TABLE "${table}" ADD CONSTRAINT "${name}" FOREIGN KEY ("${col}") REFERENCES "user"("id") ON DELETE ${action} ON UPDATE CASCADE;`;
    expect(sql.m3).toContain(fk('Photo', 'Photo_uploadedById_fkey', 'uploadedById', 'RESTRICT'));
    expect(sql.m3).toContain(fk('Photo', 'Photo_deletedById_fkey', 'deletedById', 'SET NULL'));
    expect(sql.m3).toContain(fk('Collection', 'Collection_createdById_fkey', 'createdById', 'SET NULL'));
    expect(sql.m3).toContain(fk('InviteToken', 'InviteToken_createdBy_fkey', 'createdBy', 'SET NULL'));
    expect(sql.m3).toContain(fk('InviteToken', 'InviteToken_usedById_fkey', 'usedById', 'SET NULL'));
  });
});

describe('DATA-05 migration M4: idempotent surface seed', () => {
  it('inserts memorial and featured with explicit ids and the CollectionKind cast', () => {
    expect(sql.m4).toContain(`('surface-memorial', 'memorial', 'Memorial', 'surface'::"CollectionKind", CURRENT_TIMESTAMP)`);
    expect(sql.m4).toContain(`('surface-featured', 'featured', 'Featured', 'surface'::"CollectionKind", CURRENT_TIMESTAMP)`);
  });

  it('is idempotent on slug', () => {
    expect(sql.m4).toContain('ON CONFLICT ("slug") DO NOTHING;');
    expect(sql.m4).not.toMatch(/^\s*(UPDATE|DELETE|TRUNCATE|DROP)\s/im);
  });
});

describe('QUAL-09 / D-17 Photo alt-text columns (49-02)', () => {
  const M5 = '20261218120000_photo_alt_text';
  const raw = (): string => {
    expect(existsSync(join(migrationsDir, M5, 'migration.sql'))).toBe(true);
    return readMigration(M5);
  };

  it('Photo has the six nullable alt-text columns and keeps caption', () => {
    const photo = block('model', 'Photo');
    for (const [col, type] of [
      ['altText', 'String'],
      ['captionSuggestion', 'String'],
      ['altGeneratedAt', 'DateTime'],
      ['altReviewedAt', 'DateTime'],
      ['altRequestedAt', 'DateTime'],
      ['altAttemptedAt', 'DateTime'],
      ['caption', 'String'],
    ]) {
      expect(photo).toMatch(new RegExp(`^\\s+${col}\\s+${type}\\?`, 'm'));
    }
  });

  it('the migration sorts right after the Phase 47 seed migration', () => {
    const names = readdirSync(migrationsDir)
      .filter((n) => n !== 'migration_lock.toml')
      .sort();
    expect(names[names.indexOf(M5) - 1]).toBe(M4);
  });

  it('is one additive ALTER TABLE with six ADD COLUMN clauses', () => {
    const body = stripComments(raw());
    expect(body.match(/;/g)).toHaveLength(1);
    expect(body).toMatch(/^ALTER TABLE "Photo"/);
    expect(body.match(/ADD COLUMN/g)).toHaveLength(6);
    expect(body).toContain('ADD COLUMN "altText" TEXT');
    expect(body).toContain('ADD COLUMN "captionSuggestion" TEXT');
    for (const c of ['altGeneratedAt', 'altReviewedAt', 'altRequestedAt', 'altAttemptedAt']) {
      expect(body).toContain(`ADD COLUMN "${c}" TIMESTAMP(3)`);
    }
    expect(body).not.toMatch(/NOT NULL|DEFAULT|DROP|UPDATE|CREATE INDEX/i);
  });

  it('the header documents the owner gate and ordering', () => {
    const sqlRaw = raw();
    expect(sqlRaw).toContain("applied by the owner's go in plan 49-16");
    expect(sqlRaw).toContain('never automatically');
    expect(sqlRaw).toContain('BEFORE the deploy');
    expect(sqlRaw).toMatch(/PRE-CHECK[\s\S]*SELECT column_name FROM information_schema\.columns/);
  });
});

describe('Phase 52 photo stories migration', () => {
  it('only adds, so the live site keeps working before and after it runs', () => {
    const body = stripComments(readMigration('20261230120000_photo_stories'));
    expect(body).not.toMatch(/\b(DROP|UPDATE "|DELETE FROM|TRUNCATE|RENAME|SET NOT NULL)/);
    expect(body.match(/ADD COLUMN/g)).toHaveLength(3);
    // No link to FamilyPerson: a photo must survive that person being deleted.
    expect(body).not.toContain('"FamilyPerson"');
  });
});
