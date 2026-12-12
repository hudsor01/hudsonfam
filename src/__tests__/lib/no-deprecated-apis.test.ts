// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// Deprecated APIs that tsc and ESLint do not flag (they only show as editor
// strikethroughs), so this scan keeps them out of src:
// - next/image `priority` (Next 16) — use `preload`.
// - React's `FormEvent` (@types/react 19) — use `SubmitEvent<HTMLFormElement>`
//   for submit handlers.
const SRC = path.join(process.cwd(), 'src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

const files = sourceFiles(SRC).map((full) => ({
  rel: path.relative(SRC, full).split(path.sep).join('/'),
  source: readFileSync(full, 'utf8'),
}));

function hits(pattern: RegExp) {
  return files.flatMap(({ rel, source }) =>
    [...source.matchAll(pattern)].map((m) => `${rel}: ${m[0].trim()}`),
  );
}

// `priority` as a JSX attribute inside an <Image …> element, bare or assigned.
const IMAGE_PRIORITY = /<Image\b[^>]*?\spriority(?=[\s=/>])/g;
const FORM_EVENT = /\bFormEvent\b/g;

describe('no deprecated APIs', () => {
  it('scans the source tree', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('positive controls: the patterns match the deprecated forms', () => {
    expect('<Image src="/a" fill\n  priority\n  alt="" />').toMatch(new RegExp(IMAGE_PRIORITY.source));
    expect('<Image priority={true} src="/a" alt="" />').toMatch(new RegExp(IMAGE_PRIORITY.source));
    expect('<Image src="/a" fill preload alt="" />').not.toMatch(new RegExp(IMAGE_PRIORITY.source));
    expect('function f(e: React.FormEvent) {}').toMatch(new RegExp(FORM_EVENT.source));
  });

  it('next/image never uses the deprecated `priority` prop (use `preload`)', () => {
    expect(hits(IMAGE_PRIORITY)).toEqual([]);
  });

  it('never uses the deprecated React FormEvent type (use SubmitEvent)', () => {
    expect(hits(FORM_EVENT)).toEqual([]);
  });
});
