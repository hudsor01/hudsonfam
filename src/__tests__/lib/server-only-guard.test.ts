// @vitest-environment node
//
// AUTHZ-08: server modules start with `import "server-only";` so a client
// component importing them fails at compile time.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

const SERVER_MODULES = [
  'src/lib/prisma.ts',
  'src/lib/images.ts',
  'src/lib/auth.ts',
  'src/lib/session.ts',
  'src/lib/auth-hooks.ts',
  'src/lib/email.ts',
  'src/lib/auth-email.ts',
  'src/lib/trash.ts',
  'src/lib/r2-sweep.ts',
  'src/lib/cleanup-heartbeat.ts',
];

const CLIENT_SAFE_MODULES = [
  'src/lib/auth-client.ts',
  'src/lib/schemas.ts',
  'src/lib/action-result.ts',
  'src/lib/upload-constants.ts',
  'src/lib/permissions.ts',
  'src/lib/auth-errors.ts',
  'src/lib/alt-text-state.ts',
  'src/lib/email-templates.ts',
];

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function firstImportLine(source: string): string | undefined {
  return source
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith('import '));
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('server-only guards (AUTHZ-08)', () => {
  it.each(SERVER_MODULES)('%s starts with import "server-only"', (rel) => {
    expect(firstImportLine(read(rel))).toBe('import "server-only";');
  });

  it('no "use client" file imports a server module', () => {
    const serverImport =
      /from\s+["']@\/lib\/(prisma|images|auth|session|auth-hooks|auth-email|email|trash|r2-sweep|cleanup-heartbeat)["']/;
    const offenders = sourceFiles(SRC_DIR).filter((file) => {
      const src = fs.readFileSync(file, 'utf8').trimStart();
      const isClient = /^(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(src);
      return isClient && serverImport.test(src);
    });
    expect(offenders.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it.each(CLIENT_SAFE_MODULES)('%s does not import server-only', (rel) => {
    expect(read(rel)).not.toContain('server-only');
  });
});
