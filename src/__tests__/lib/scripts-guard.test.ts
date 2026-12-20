// @vitest-environment node
// DATA-09: the production one-off scripts are gone and no script hard-codes a row id.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const CUID = /\bc[a-z0-9]{24}\b/;

function tsFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.ts'))
    .map((e) => join(dir, e.name));
}

describe('DATA-09 production one-off scripts', () => {
  it.each([
    'scripts/fix-photo-data.ts',
    'scripts/verify-db-state.ts',
    'prisma/seed-content.ts',
  ])('%s is deleted', (file) => {
    expect(existsSync(join(root, file))).toBe(false);
  });

  it('package.json drops verify:db and seed:content but keeps verify:roundtrip', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts).not.toHaveProperty('verify:db');
    expect(pkg.scripts).not.toHaveProperty('seed:content');
    expect(pkg.scripts['verify:roundtrip']).toBe('bun run scripts/round-trip-verify.ts');
  });

  const files = [...tsFiles('scripts'), ...tsFiles('prisma')];

  describe('sweep-orphans dry run (Phase 50 D-09)', () => {
    const path = 'scripts/sweep-orphans.ts';
    const src = existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : '';

    it('exists and is pinned to dry run', () => {
      expect(existsSync(join(root, path))).toBe(true);
      expect(src).toContain('dryRun: true');
    });

    it.each(['dryRun: false', '--apply', 'deleteKeys'])('does not contain %s', (needle) => {
      expect(src).not.toContain(needle);
    });

    it('never logs an object key', () => {
      expect(src).not.toMatch(/console\.log\([^)]*\.key\b/);
    });
  });

  it('scans a non-empty set of scripts', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)('%s contains no UUID or cuid literal', (file) => {
    const src = readFileSync(join(root, file), 'utf8');
    expect(src).not.toMatch(UUID);
    expect(src).not.toMatch(CUID);
  });
});
