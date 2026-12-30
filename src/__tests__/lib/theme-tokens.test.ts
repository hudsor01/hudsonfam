// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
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

// `bg-<token>/10` over a surface, blended per channel (sRGB approximation of
// Tailwind's color-mix; the margins below are far larger than the difference).
function tint(fg: string, surface: string, alpha: number): string {
  return (
    '#' +
    [1, 3, 5]
      .map((i) => {
        const a = parseInt(fg.slice(i, i + 2), 16);
        const b = parseInt(surface.slice(i, i + 2), 16);
        return Math.round(a * alpha + b * (1 - alpha)).toString(16).padStart(2, '0');
      })
      .join('')
  );
}

// success text on its own tint is 3.89:1 (linen) / 4.17:1 (card), so these
// notices use foreground text and put the success color on the icon only.
describe('success notices on their 10% tint (AuthAlert, invite notice)', () => {
  for (const surface of ['background', 'card'] as const) {
    const bg = () => tint(tokens['success'], tokens[surface], 0.1);
    it(`foreground text on bg-success/10 over ${surface} is at least 4.5:1`, () => {
      expect(contrast(tokens['foreground'], bg())).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('invite link text (WR-C04)', () => {
  it('foreground on background is at least 4.5:1 (accent is not used for the link text)', () => {
    expect(contrast(tokens['foreground'], tokens['background'])).toBeGreaterThanOrEqual(4.5);
  });
});

// FIX-04: --accent and --text-dim are for lines, fills and glyphs. As text they
// are 2.08:1 and 2.99:1, so words use text-gold and text-muted-foreground.
describe('faint text', () => {
  it.each(['gold', 'muted-foreground'])('%s is at least 4.5:1 on the page and on cards', (name) => {
    expect(contrast(tokens[name], tokens['background'])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens[name], tokens['card'])).toBeGreaterThanOrEqual(4.5);
  });

  it('gold is at least 4.5:1 on its own badge tint', () => {
    for (const surface of ['background', 'card']) {
      expect(contrast(tokens['gold'], tint(tokens['accent'], tokens[surface], 0.15))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('no component writes text in the faint colors', () => {
    const src = path.join(ROOT, 'src');
    const offenders = (readdirSync(src, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.tsx') && !f.startsWith('__tests__'))
      .filter((f) => /(?<![\w-])text-(?:text-dim|accent)(?![\w-])/.test(readFileSync(path.join(src, f), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
