// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// Design rule: the site uses flat theme colors only, never gradients. Fails on
// Tailwind gradient utilities (v3 bg-gradient-*, v4 bg-linear-*/bg-radial*/
// bg-conic*), gradient color stops (from-/via-/to-), and CSS gradient
// functions anywhere in src (including globals.css and inline styles).
const SRC = path.join(process.cwd(), 'src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : sourceFiles(full);
    return /\.(tsx?|mdx?|css)$/.test(name) ? [full] : [];
  });
}

const GRADIENT_UTILITY =
  /(?<![\w-])(?:[\w-]+:)*(?:bg-gradient-|bg-linear-|bg-radial|bg-conic|(?:from|via|to)-(?:primary|secondary|accent|muted|card|background|foreground|popover|destructive|success|warning|border|input|ring|overlay|sidebar|text-dim|chart|green|purple|emerald|blue|orange|teal|yellow|transparent|current|inherit|\[|\d))[\w/[\]().%-]*/g;
const GRADIENT_FUNCTION = /\b(?:repeating-)?(?:linear|radial|conic)-gradient\s*\(/g;

const files = sourceFiles(SRC).map((full) => ({
  rel: path.relative(SRC, full).split(path.sep).join('/'),
  lines: readFileSync(full, 'utf8').split('\n'),
}));

function hits(pattern: RegExp) {
  return files.flatMap(({ rel, lines }) =>
    lines.flatMap((line, i) => [...line.matchAll(pattern)].map((m) => `${rel}:${i + 1} ${m[0]}`)),
  );
}

describe('no gradients', () => {
  it('scans the source tree, including globals.css', () => {
    expect(files.some((f) => f.rel === 'styles/globals.css')).toBe(true);
    expect(files.length).toBeGreaterThan(50);
  });

  it('uses no Tailwind gradient utilities or color stops', () => {
    expect(hits(GRADIENT_UTILITY)).toEqual([]);
  });

  it('uses no CSS gradient functions', () => {
    expect(hits(GRADIENT_FUNCTION)).toEqual([]);
  });

  it('the patterns catch the old styles (self-check)', () => {
    const samples = [
      'bg-gradient-to-br from-primary to-primary/80',
      'bg-linear-to-br/oklch from-accent/20 to-accent/5',
      'hover:bg-radial from-[#fff]',
      'bg-conic-180 via-transparent',
    ];
    for (const s of samples) expect([...s.matchAll(GRADIENT_UTILITY)].length).toBeGreaterThan(0);
    expect('background: linear-gradient(red, blue)').toMatch(GRADIENT_FUNCTION);
    // Ordinary classes are not flagged.
    for (const ok of ['top-4', 'to-be', 'mx-auto', 'from', 'bg-primary/10', 'translate-x-1/2', 'origin-top'])
      expect([...ok.matchAll(GRADIENT_UTILITY)]).toEqual([]);
  });
});
