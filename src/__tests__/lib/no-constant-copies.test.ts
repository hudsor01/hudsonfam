// @vitest-environment node
//
// QUAL-01 (audit QA-01): tests that assert on their own copies of constants are
// removed. A test must import the production-exported constant instead of
// redeclaring it, otherwise drift between the copy and the real value goes
// unnoticed. Deliberate guardrail (D-11): fails on any new local copy.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.cwd(), 'src');
const PRODUCTION_DIRS = ['lib', 'app', 'components'].map((d) => path.join(SRC, d));
const TESTS_DIR = path.join(SRC, '__tests__');

function walk(dir: string, skipTests: boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipTests && entry.name === '__tests__') return [];
      return walk(full, skipTests);
    }
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

describe('tests do not redeclare production constants (QUAL-01)', () => {
  it('no test file declares a const that production code exports', () => {
    const exported = new Set<string>();
    for (const file of PRODUCTION_DIRS.flatMap((d) => walk(d, true))) {
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(/^export const ([A-Z][A-Z0-9_]+)\b/gm)) exported.add(m[1]);
    }
    expect(exported.size).toBeGreaterThan(0);

    const offenders: string[] = [];
    for (const file of walk(TESTS_DIR, false)) {
      if (file === __filename) continue;
      const src = fs.readFileSync(file, 'utf8');
      for (const name of exported) {
        if (new RegExp(`\\bconst\\s+${name}\\s*=`).test(src)) {
          offenders.push(`${path.relative(process.cwd(), file)}: ${name}`);
        }
      }
    }

    expect(
      offenders,
      `Import these constants from production code instead of redeclaring them:\n${offenders.join('\n')}`,
    ).toEqual([]);
  });
});
