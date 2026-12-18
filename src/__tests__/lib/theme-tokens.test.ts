// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PRIMARY, PRIMARY_FOREGROUND, MUTED, TEXT_DIM } from '@/lib/theme-tokens';

// QUAL-04: Satori (favicon) and standalone SVG responses cannot resolve CSS
// variables, so src/lib/theme-tokens.ts mirrors globals.css and this test pins
// it. D-13: the token values themselves stay unchanged in this phase.
const ROOT = process.cwd();
const css = readFileSync(path.join(ROOT, 'src/styles/globals.css'), 'utf8');

function rootTokens(source: string): Record<string, string> {
  const block = source.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '';
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)) {
    out[m[1]] = m[2].toLowerCase();
  }
  return out;
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const tokens = rootTokens(css);

describe('theme-tokens mirror globals.css', () => {
  it('PRIMARY equals --primary', () => {
    expect(PRIMARY.toLowerCase()).toBe(tokens['primary']);
  });
  it('PRIMARY_FOREGROUND equals --primary-foreground', () => {
    expect(PRIMARY_FOREGROUND.toLowerCase()).toBe(tokens['primary-foreground']);
  });
  it('MUTED equals --muted', () => {
    expect(MUTED.toLowerCase()).toBe(tokens['muted']);
  });
  it('TEXT_DIM equals --text-dim', () => {
    expect(TEXT_DIM.toLowerCase()).toBe(tokens['text-dim']);
  });
});

describe('toasts use the light theme', () => {
  const sonner = readFileSync(path.join(ROOT, 'src/components/ui/sonner.tsx'), 'utf8');

  it('sets theme="light"', () => {
    expect(sonner).toContain('theme="light"');
  });
  it('does not use next-themes, useTheme or dark: utilities', () => {
    expect(sonner).not.toContain('next-themes');
    expect(sonner).not.toContain('useTheme');
    expect(sonner).not.toContain('dark:');
  });
  it('maps every toast CSS variable to a var(--...) token', () => {
    const pairs = [...sonner.matchAll(/"(--[\w-]+)":\s*"([^"]+)"/g)];
    expect(pairs.length).toBeGreaterThanOrEqual(9);
    for (const [, name, value] of pairs) {
      expect(value, name).toMatch(/^var\(--[\w-]+\)$/);
    }
  });
});

describe('success toast contrast', () => {
  it('success text on popover is at least 4.5:1', () => {
    expect(contrast(tokens['success'], tokens['popover'])).toBeGreaterThanOrEqual(4.5);
  });
});
