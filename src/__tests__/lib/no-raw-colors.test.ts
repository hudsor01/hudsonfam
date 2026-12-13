// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// CLAUDE.md: every color comes from src/styles/globals.css. This scan fails on
// raw Tailwind palette classes (text-gray-500, bg-white, ring-black/10, ...) and
// on arbitrary color literals inside class names (bg-[#fff], shadow-[..rgba()..]).
const SRC = path.join(process.cwd(), 'src');

// Files allowed to hold literal colors, with the reason.
const LITERAL_COLOR_ALLOWLIST: Record<string, string> = {
  // next/og (Satori) cannot resolve CSS variables; values mirror --primary /
  // --primary-foreground and are documented in the file.
  'app/icon.tsx': 'Satori favicon',
  // Standalone SVG response, rendered without page CSS; mirrors --muted / --text-dim.
  'app/api/images/placeholder/[id]/route.ts': 'standalone SVG',
  'lib/email-templates.ts':
    'email clients cannot resolve CSS variables; values pinned to globals.css by email-template-colors.test.ts',
};

const PALETTE =
  'slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const COLOR_UTILITY =
  'bg|text|border(?:-[xytrblse])?|divide|outline|ring|ring-offset|inset-ring|shadow|inset-shadow|drop-shadow|text-shadow|fill|stroke|from|via|to|decoration|caret|accent|placeholder';
// Shade-suffixed palette names (green-400) or white/black. The bare names
// (text-green, bg-teal) are globals.css tokens and stay allowed.
const RAW_PALETTE_CLASS = new RegExp(
  `(?<![\\w-])(?:[\\w-]+:)*-?(?:${COLOR_UTILITY})-(?:(?:${PALETTE})-\\d{2,3}|white|black)(?:\\/\\d+)?(?![\\w-])`,
  'g',
);
const ARBITRARY_COLOR_CLASS = /(?<![\w-])(?:[\w-]+:)*[\w-]+-\[[^\]\s]*(?:#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\(|oklch\(|oklab\()[^\]\s]*\]/g;
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab)\(/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === '__tests__' ? [] : sourceFiles(full);
    return /\.(tsx?|mdx?)$/.test(name) ? [full] : [];
  });
}

const files = sourceFiles(SRC).map((full) => ({
  rel: path.relative(SRC, full).split(path.sep).join('/'),
  lines: readFileSync(full, 'utf8').split('\n'),
}));

function hits(pattern: RegExp, skip: (rel: string) => boolean = () => false) {
  return files.flatMap(({ rel, lines }) =>
    skip(rel)
      ? []
      : lines.flatMap((line, i) => [...line.matchAll(pattern)].map((m) => `${rel}:${i + 1} ${m[0]}`)),
  );
}

describe('no raw colors outside globals.css', () => {
  it('scans the source tree', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('uses no raw Tailwind palette classes', () => {
    expect(hits(RAW_PALETTE_CLASS)).toEqual([]);
  });

  it('uses no arbitrary color literals in class names', () => {
    expect(hits(ARBITRARY_COLOR_CLASS)).toEqual([]);
  });

  it('has no hex/rgb/hsl/oklch literals except the allowlisted files', () => {
    expect(hits(COLOR_LITERAL, (rel) => rel in LITERAL_COLOR_ALLOWLIST)).toEqual([]);
  });

  it('allowlist entries still exist (prune stale exceptions)', () => {
    for (const rel of Object.keys(LITERAL_COLOR_ALLOWLIST)) {
      expect(files.some((f) => f.rel === rel), rel).toBe(true);
    }
  });

  it('the patterns catch what they should', () => {
    const sample = (p: RegExp, s: string) => [...s.matchAll(p)].map((m) => m[0]);
    expect(sample(RAW_PALETTE_CLASS, 'a text-white hover:bg-black/50 border-gray-200 file:text-white')).toEqual([
      'text-white',
      'hover:bg-black/50',
      'border-gray-200',
      'file:text-white',
    ]);
    expect(sample(RAW_PALETTE_CLASS, 'text-green bg-teal/10 text-primary-foreground bg-overlay/95 inset-ring-white/5')).toEqual([
      'inset-ring-white/5',
    ]);
    expect(sample(ARBITRARY_COLOR_CLASS, 'bg-[#fff] shadow-[0_1px_rgba(0,0,0,.1)] w-[320px]')).toEqual([
      'bg-[#fff]',
      'shadow-[0_1px_rgba(0,0,0,.1)]',
    ]);
  });
});
