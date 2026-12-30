// @vitest-environment node
//
// AUTHZ-07: the dashboard layout's auth check runs inside Suspense, concurrently
// with the page. Every dashboard page must run its own role check before any query.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DASHBOARD_DIR = path.resolve(ROOT, 'src/app/(dashboard)');

function pageFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return pageFiles(full);
    return entry.name === 'page.tsx' ? [full] : [];
  });
}

const CHECK = /require(Role|Session|FamilyTreeEditor)\(/;

function rel(file: string): string {
  return path.relative(ROOT, file);
}

describe('dashboard pages run their own role check (AUTHZ-07)', () => {
  const files = pageFiles(DASHBOARD_DIR);

  it('finds dashboard pages', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('every page.tsx calls requireRole( or requireSession(', () => {
    const offenders = files
      .filter((file) => !CHECK.test(fs.readFileSync(file, 'utf8')))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it('the role check precedes the first prisma. / getUncollectedPhotos( call', () => {
    const offenders = files
      .filter((file) => {
        const src = fs.readFileSync(file, 'utf8');
        const check = src.search(CHECK);
        if (check === -1) return false;
        const queries = [src.indexOf('prisma.'), src.indexOf('getUncollectedPhotos(')].filter(
          (i) => i !== -1,
        );
        return queries.some((i) => i < check);
      })
      .map(rel);
    expect(offenders).toEqual([]);
  });
});
