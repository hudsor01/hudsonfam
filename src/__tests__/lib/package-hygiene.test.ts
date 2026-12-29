// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// DEPS-01: the repo is bun-only. The manifest must pin packageManager to
// bun >= 1.4.5 (Phase 46, D-05) and no pnpm lockfile or workspace file may exist at the root.
const ROOT = process.cwd();
const pkg = JSON.parse(
  fs.readFileSync(path.resolve(ROOT, 'package.json'), 'utf8'),
) as {
  packageManager?: string;
  engines?: { node?: string };
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  resolutions?: Record<string, string>;
  overrides?: Record<string, string>;
};

function atLeast(v: number[], min: number[]): boolean {
  for (let i = 0; i < min.length; i++) {
    if (v[i] !== min[i]) return v[i] > min[i];
  }
  return true;
}

describe('package hygiene (DEPS-01)', () => {
  // Policy, not a literal: a manual bump may raise the pinned version.
  it('declares an exact bun packageManager (bun >= 1.4.5)', () => {
    const m = /^bun@(\d+)\.(\d+)\.(\d+)$/.exec(pkg.packageManager ?? '');
    expect(m).not.toBeNull();
    expect(atLeast(m!.slice(1).map(Number), [1, 4, 5])).toBe(true);
  });

  it('has no pnpm-lock.yaml at the repo root', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'pnpm-lock.yaml'))).toBe(false);
  });

  it('has no pnpm-workspace.yaml at the repo root', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'pnpm-workspace.yaml'))).toBe(false);
  });
});

// DEPS-04: the kysely pin was removed with Better Auth 1.7.29 (DEPS-03, 42-09),
// so there is no `resolutions` key. Three overrides are allowed.
// 1. `effect` (Phase 48 D-09): @prisma/config 7.10.1 pins effect 3.20.0 exactly
// (GHSA-7589-6fvf-x4pw, patched in 3.22.1). Remove the override when
// @prisma/config ships effect >= 3.22.1.
// 2. `mysql2` (exception to D-09, owner-approved 2026-12-29): prisma 7.10.1 pins
// mysql2 3.24.4 exactly (GHSA-f763-mv98-7rv9, affects <= 3.24.6). Remove the
// override when prisma moves off 7.10.1; the test below fails until it is gone.
// 3. `typescript@<6.1.0` (owner-approved 2026-12-29): typescript-eslint refuses to
// run on TypeScript 7, so only packages that declare typescript <6.1.0 get
// Microsoft's TypeScript 6 package. tsc and next build use the root 7.x. Remove it
// when typescript-eslint supports 7 (typescript-eslint issue 13496).
describe('resolutions and overrides policy (DEPS-04, D-09)', () => {
  it('has no resolutions key', () => {
    expect(pkg.resolutions).toBeUndefined();
  });

  // Policy, not a literal: the test still passes after the override is deleted.
  it('overrides only effect, mysql2 and the TypeScript 6 API for lint', () => {
    for (const key of Object.keys(pkg.overrides ?? {})) {
      expect(['effect', 'mysql2', 'typescript@<6.1.0']).toContain(key);
    }
  });

  it('keeps the root typescript on 7.x and TypeScript 6 for lint only', () => {
    const v = pkg.overrides?.['typescript@<6.1.0'];
    if (v === undefined) return;
    expect(v).toMatch(/^npm:@typescript\/typescript6@\^6\./);
    expect(pkg.devDependencies?.typescript).toMatch(/^\^7\./);
  });

  // The scoped override makes bun write lockfileVersion 3, which the bun in
  // Vercel's build image (1.3.14) cannot read, so vercel.json pins the installer.
  it('installs on Vercel with the packageManager bun and a frozen lockfile', () => {
    const vercel = JSON.parse(
      fs.readFileSync(path.resolve(ROOT, 'vercel.json'), 'utf8'),
    ) as { installCommand?: string };
    expect(vercel.installCommand).toBe(
      `bunx ${pkg.packageManager} install --frozen-lockfile`,
    );
  });

  it('pins the effect override exactly to a patched 3.x (D-09)', () => {
    const v = pkg.overrides?.effect;
    if (v !== undefined) {
      const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v);
      expect(m).not.toBeNull();
      const parts = m!.slice(1).map(Number);
      expect(parts[0]).toBe(3);
      expect(atLeast(parts, [3, 22, 1])).toBe(true);
    }
  });

  it('allows the mysql2 override only at 3.27.0 and only with prisma 7.10.1', () => {
    const v = pkg.overrides?.mysql2;
    if (v === undefined) return;
    expect(v).toBe('3.27.0');
    const lock = fs.readFileSync(path.resolve(ROOT, 'bun.lock'), 'utf8');
    const resolved = (name: string) =>
      [...lock.matchAll(new RegExp(`\\["${name}@([^"]+)"`, 'g'))].map((m) => m[1]);
    expect(resolved('mysql2')).toEqual(['3.27.0']);
    expect(
      resolved('prisma'),
      'prisma moved off 7.10.1: remove the mysql2 override, then run bun audit',
    ).toEqual(['7.10.1']);
  });

  it('resolves effect to a patched version in bun.lock (IN-03)', () => {
    const lock = fs.readFileSync(path.resolve(ROOT, 'bun.lock'), 'utf8');
    const resolved = [...lock.matchAll(/"effect@(\d+)\.(\d+)\.(\d+)"/g)].map((m) =>
      m.slice(1).map(Number),
    );
    expect(resolved.length).toBeGreaterThan(0);
    for (const v of resolved) {
      expect(atLeast(v, [3, 22, 1]), `bun.lock resolves effect@${v.join('.')}`).toBe(true);
    }
  });

  it('declares postcss as an exact direct dependency (>= 8.5.34)', () => {
    const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(pkg.dependencies?.postcss ?? '');
    expect(m).not.toBeNull();
    expect(atLeast(m!.slice(1).map(Number), [8, 5, 34])).toBe(true);
  });
});

// DEPS-15: motion, date-fns and @tanstack/zod-form-adapter were unused and
// were removed (D-03). dotenv is declared because prisma.config.ts and
// src/__tests__/setup.ts import it directly.
describe('unused dependencies removed (DEPS-15)', () => {
  it('declares none of the removed packages', () => {
    const declared = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const name of [
      'motion',
      'framer-motion',
      'date-fns',
      '@tanstack/zod-form-adapter',
    ]) {
      expect(declared).not.toHaveProperty(name);
    }
  });

  // Policy, not a literal: a manual bump may raise the major or pin exactly.
  it('declares dotenv (>= 17) as a devDependency', () => {
    const m = /^[\^~]?(\d+)\.(\d+)\.(\d+)$/.exec(pkg.devDependencies?.dotenv ?? '');
    expect(m).not.toBeNull();
    expect(atLeast(m!.slice(1).map(Number), [17, 0, 0])).toBe(true);
  });
});

// DEPS-12: @types/node must match the Vercel runtime major, which is set by
// engines.node (it overrides the project Node.js setting).
describe('Node runtime parity (DEPS-12)', () => {
  it('declares engines.node 26.x', () => {
    expect(pkg.engines?.node).toBe('26.x');
  });

  it('keeps the @types/node major equal to the engines.node major', () => {
    const types = /^[\^~]?(\d+)\./.exec(pkg.devDependencies?.['@types/node'] ?? '');
    const engines = /^[\^~]?(\d+)\./.exec(pkg.engines?.node ?? '');
    expect(types).not.toBeNull();
    expect(engines).not.toBeNull();
    expect(types![1]).toBe(engines![1]);
  });

  // CI runs eslint, tsc and vitest on the Node that setup-node installs, so it
  // must be the same version range the production runtime uses.
  it('runs CI on the engines.node version via a SHA-pinned setup-node', () => {
    const ci = fs.readFileSync(
      path.resolve(ROOT, '.github/workflows/ci.yml'),
      'utf8',
    );
    expect(ci).toMatch(/uses: actions\/setup-node@[0-9a-f]{40} # v\d+\.\d+\.\d+/);
    const nodeVersion = /^\s+node-version:\s*['"]?([^'"\s#]+)/m.exec(ci);
    expect(nodeVersion).not.toBeNull();
    expect(nodeVersion![1]).toBe(pkg.engines?.node);
  });
});

describe('lint gate (QUAL-02, Phase 50 D-10)', () => {
  it('lint script fails on any warning', () => {
    expect(pkg.scripts?.lint).toBe('eslint --max-warnings=0');
  });

  it('CI runs the lint script', () => {
    const ci = fs.readFileSync(
      path.resolve(ROOT, '.github', 'workflows', 'ci.yml'),
      'utf8',
    );
    expect(ci).toContain('run: bun run lint');
  });
});
