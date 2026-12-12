// @vitest-environment node
// AUTHZ-08 (44-02): Better Auth database rate limiting table parity
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAuthTables } from 'better-auth/db';
import type { BetterAuthOptions } from 'better-auth';

const root = process.cwd();
const schema = readFileSync(join(root, 'prisma/schema.prisma'), 'utf8');
const migration = readFileSync(
  join(root, 'prisma/migrations/20261211180000_add_rate_limit/migration.sql'),
  'utf8',
);

const normalized = migration
  .split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join(' ')
  .replace(/\s+/g, ' ')
  .trim();

describe('Better Auth rateLimit table definition', () => {
  it('exposes key/count/lastRequest for database storage', () => {
    const t = getAuthTables({
      rateLimit: { storage: 'database' },
    } as BetterAuthOptions).rateLimit;
    expect(t.modelName).toBe('rateLimit');
    expect(Object.keys(t.fields).sort()).toEqual(['count', 'key', 'lastRequest']);
    expect(t.fields.key.unique).toBe(true);
    expect(t.fields.lastRequest.bigint).toBe(true);
  });

  it('adds no rateLimit table for memory storage', () => {
    expect(getAuthTables({} as BetterAuthOptions).rateLimit).toBeUndefined();
  });
});

describe('schema.prisma RateLimit model', () => {
  it('mirrors the Better Auth fields', () => {
    expect(schema).toContain('model RateLimit {');
    expect(schema).toContain('key         String @unique');
    expect(schema).toContain('count       Int');
    expect(schema).toContain('lastRequest BigInt');
    expect(schema).toContain('@@map("rateLimit")');
  });
});

describe('rateLimit migration', () => {
  it('contains exactly the table and unique index', () => {
    expect(normalized).toBe(
      'CREATE TABLE "rateLimit" ( "id" TEXT NOT NULL, "key" TEXT NOT NULL, "count" INTEGER NOT NULL, "lastRequest" BIGINT NOT NULL, CONSTRAINT "rateLimit_pkey" PRIMARY KEY ("id") ); CREATE UNIQUE INDEX "rateLimit_key_key" ON "rateLimit"("key");',
    );
  });
});
