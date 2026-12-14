// @vitest-environment node
// DATA-08 / audit BUG-07: static guard for the pg Pool registered with Vercel's attachDatabasePool.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const src = readFileSync(join(root, 'src/lib/prisma.ts'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>;
};

const firstImport = src
  .split('\n')
  .map((l) => l.trim())
  .find((l) => l.startsWith('import '));

describe('prisma pool wiring (DATA-08)', () => {
  it('keeps server-only as the first import and imports Pool and attachDatabasePool', () => {
    expect(firstImport).toBe('import "server-only";');
    expect(src).toMatch(/import \{ Pool \} from "pg";/);
    expect(src).toMatch(/import \{ attachDatabasePool \} from "@vercel\/functions";/);
  });

  it('registers the pool and hands the same Pool to PrismaPg', () => {
    expect(src.match(/attachDatabasePool\(pool\)/g)).toHaveLength(1);
    expect(src).toContain('new Pool(');
    expect(src).toContain('new PrismaPg(pool');
  });

  it('closes idle connections quickly so functions are not pinned', () => {
    expect(src).toContain('min: 0');
    expect(src).toContain('idleTimeoutMillis: 5_000');
    expect(src).not.toContain('min: 2');
    expect(src).not.toContain('idleTimeoutMillis: 30_000');
  });

  it('keeps the size, connect timeout, statement timeouts and strict SSL', () => {
    expect(src).toContain('max: 10');
    expect(src).toContain('connectionTimeoutMillis: 5_000');
    expect(src).toContain('statement_timeout: 30_000');
    expect(src).toContain('idle_in_transaction_session_timeout: 60_000');
    expect(src).toContain('withStrictSsl(process.env.DATABASE_URL)');
  });

  it('keeps both pool error callbacks', () => {
    expect(src).toContain('onPoolError');
    expect(src).toContain('onConnectionError');
  });

  it('pins @vercel/functions exactly to 3.13.0', () => {
    expect(pkg.dependencies?.['@vercel/functions']).toBe('3.13.0');
  });
});
