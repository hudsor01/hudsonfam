// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// DEPS-01: the repo is bun-only. The manifest must pin packageManager to
// bun@1.3.14 and no pnpm lockfile or workspace file may exist at the root.
const ROOT = process.cwd();
const pkg = JSON.parse(
  fs.readFileSync(path.resolve(ROOT, 'package.json'), 'utf8'),
) as {
  packageManager?: string;
  dependencies?: Record<string, string>;
  resolutions?: Record<string, string>;
};

describe('package hygiene (DEPS-01)', () => {
  it('declares packageManager bun@1.3.14', () => {
    expect(pkg.packageManager).toBe('bun@1.3.14');
  });

  it('has no pnpm-lock.yaml at the repo root', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'pnpm-lock.yaml'))).toBe(false);
  });

  it('has no pnpm-workspace.yaml at the repo root', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'pnpm-workspace.yaml'))).toBe(false);
  });
});

// DEPS-04: the temporary kysely pin was removed with Better Auth 1.7.29
// (DEPS-03, 42-09). No override may force a version onto the dependency graph.
describe('resolutions policy (DEPS-04)', () => {
  it('has no resolutions key', () => {
    expect(pkg.resolutions).toBeUndefined();
  });

  it('declares postcss 8.5.34 as a direct dependency', () => {
    expect(pkg.dependencies?.postcss).toBe('8.5.34');
  });
});
