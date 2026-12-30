// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { compile } from 'tailwindcss';

// Compiles src/styles/globals.css with the real Tailwind compiler and asserts on
// the generated CSS, so a regression in the base layer or the shadow scale is
// caught even if the source is restructured.
const ROOT = process.cwd();
const GLOBALS = path.join(ROOT, 'src/styles/globals.css');
const PACKAGE_STYLES: Record<string, string> = {
  tailwindcss: 'node_modules/tailwindcss/index.css',
  'tw-animate-css': 'node_modules/tw-animate-css/dist/tw-animate.css',
};

async function loadStylesheet(id: string, base: string) {
  const file = id.startsWith('.') ? path.resolve(base, id) : path.join(ROOT, PACKAGE_STYLES[id]);
  return { path: file, base: path.dirname(file), content: readFileSync(file, 'utf8') };
}

let build: (candidates: string[]) => string;

beforeAll(async () => {
  const compiler = await compile(readFileSync(GLOBALS, 'utf8'), {
    base: path.dirname(GLOBALS),
    loadStylesheet,
  });
  build = (candidates) => compiler.build(candidates);
});

// Slice of `css` from `start` through the brace that closes the block opened there.
function block(css: string, start: number): string {
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error(`unterminated block at ${start}`);
}

// The app's own `@layer base { ... }` block (the last one; the first is preflight).
function appBaseLayer(css: string): string {
  const start = css.lastIndexOf('@layer base {');
  expect(start).toBeGreaterThan(css.indexOf('@layer base {'));
  return block(css, start);
}

// WCAG 2.x contrast ratio between two #rrggbb colors.
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// A `:root` token's literal value from the globals.css source.
function rootToken(name: string): string {
  const root = readFileSync(GLOBALS, 'utf8').match(/:root \{([^}]*)\}/)![1];
  const match = root.match(new RegExp(`--${name}: (#[0-9a-f]{6});`));
  expect(match, `:root --${name}`).not.toBeNull();
  return match![1];
}

function rule(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\:/]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped} \\{([^}]*)\\}`));
  expect(match, `rule for ${selector}`).not.toBeNull();
  return match![1];
}

describe('globals.css base layer', () => {
  it('defaults every border (incl. pseudo-elements) to the --border token, not currentColor', () => {
    const base = appBaseLayer(build([]));
    expect(base).toContain(
      '*, ::after, ::before, ::backdrop, ::file-selector-button {\n    border-color: var(--border);',
    );
  });

  it('defaults outlines to the full-strength ring token (it paints the browser focus ring)', () => {
    const base = appBaseLayer(build([]));
    expect(base).toMatch(/\* \{\s*outline-color: var\(--ring\);\s*\}/);
    // No alpha mix: shadcn's ring/50 drops the default focus ring to ~1.8:1.
    expect(base).not.toMatch(/outline-color: color-mix/);
  });

  it('keeps primary readable as small text and behind white text (>= 4.5:1)', () => {
    for (const surface of ['background', 'card', 'primary-foreground']) {
      expect(contrast(rootToken('primary'), rootToken(surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the ring token at WCAG 1.4.11 focus contrast (>= 3:1) on page and card surfaces', () => {
    const ring = rootToken('ring');
    expect(contrast(ring, rootToken('background'))).toBeGreaterThanOrEqual(3);
    expect(contrast(ring, rootToken('card'))).toBeGreaterThanOrEqual(3);
  });

  it('themes text selection with the primary tint and foreground text, not the OS blue', () => {
    const base = appBaseLayer(build([]));
    expect(base).toMatch(
      /::selection \{\s*background-color: var\(--primary\);[\s\S]*?color-mix\(in oklab, var\(--primary\) 20%, transparent\)[\s\S]*?color: var\(--foreground\);\s*\}/,
    );
  });

  it('sets body surface/text from theme tokens and restores the pointer cursor on buttons', () => {
    const base = appBaseLayer(build([]));
    expect(base).toMatch(/body \{\s*background-color: var\(--background\);\s*color: var\(--foreground\);/);
    expect(base).toMatch(/button:not\(:disabled\), \[role="button"\]:not\(:disabled\) \{\s*cursor: pointer;/);
  });

  it('keeps explicit border utilities in a later cascade layer than the base default', () => {
    const css = build(['border-destructive/25']);
    // Layer precedence is fixed by the order in which layer names are first
    // declared (statement or block), not by where the rules sit in the file.
    expect(css).toContain('@layer theme, base, components, utilities;');
    const firstSeen: string[] = [];
    for (const [, names] of css.matchAll(/@layer ([\w-]+(?:\s*,\s*[\w-]+)*)\s*[;{]/g)) {
      for (const name of names.split(/\s*,\s*/)) if (!firstSeen.includes(name)) firstSeen.push(name);
    }
    expect(firstSeen.indexOf('base')).toBeGreaterThanOrEqual(0);
    expect(firstSeen.indexOf('base')).toBeLessThan(firstSeen.indexOf('utilities'));

    // The app default is a top-level `@layer base` block (not nested in another
    // layer or rule) ...
    const baseStart = css.lastIndexOf('@layer base {');
    const before = css.slice(0, baseStart);
    expect(before.split('{').length).toBe(before.split('}').length);
    expect(appBaseLayer(css)).toContain('border-color: var(--border);');
    // ... and the explicit utility is emitted only inside `@layer utilities`.
    const utilities = block(css, css.indexOf('@layer utilities {'));
    expect(utilities).toContain('.border-destructive\\/25 {');
    expect(css.split('.border-destructive\\/25 {')).toHaveLength(2);
  });
});

describe('form control boundary (WCAG 1.4.11, WR-C09)', () => {
  it('border-input-border resolves to the muted-foreground token (an alias, no new value)', () => {
    expect(rule(build(['border-input-border']), '.border-input-border')).toContain(
      'border-color: var(--muted-foreground);',
    );
  });

  it('muted-foreground reaches 3:1 against card, background and muted', () => {
    const edge = rootToken('muted-foreground');
    expect(contrast(edge, rootToken('card'))).toBeGreaterThanOrEqual(3);
    expect(contrast(edge, rootToken('background'))).toBeGreaterThanOrEqual(3);
    expect(contrast(edge, rootToken('muted'))).toBeGreaterThanOrEqual(3);
  });

  // [file, component whose control edge is checked]
  it.each([
    ['input', 'Input'],
    ['textarea', 'Textarea'],
    ['select', 'SelectTrigger'],
    ['checkbox', 'Checkbox'],
    ['radio-group', 'RadioGroupItem'],
  ])('ui/%s (%s) draws its edge with border-input-border, not the 1.30:1 input/border token', (file, name) => {
    const src = readFileSync(path.join(ROOT, `src/components/ui/${file}.tsx`), 'utf8');
    const start = src.search(new RegExp(`(function|const) ${name}\\b`));
    expect(start, name).toBeGreaterThanOrEqual(0);
    const next = src.slice(start + 1).search(/\n(function|const) [A-Z]/);
    const body = next < 0 ? src.slice(start) : src.slice(start, start + 1 + next);
    expect(body).toContain(' border-input-border ');
    expect(body).not.toMatch(/ border-(input|border) /);
  });
});

describe('globals.css shadow scale', () => {
  const WARM = 'rgba(67, 52, 42,';
  const scale: Record<string, string> = {
    shadow: 'subtle',
    'shadow-2xs': 'subtle',
    'shadow-xs': 'subtle',
    'shadow-sm': 'subtle',
    'shadow-md': 'card',
    'shadow-lg': 'elevated',
    'shadow-xl': 'elevated',
    'shadow-2xl': 'elevated',
  };

  it.each(Object.entries(scale))('%s aliases the warm shadow-%s token', (cls, token) => {
    const css = build([cls, `shadow-${token}`]);
    const strip = (v: string) => v.replace(/var\(--tw-shadow-color, (rgba\([^)]*\))\)/g, '$1');
    expect(rule(css, `.${cls}`)).toContain(WARM);
    expect(rule(css, `.${cls}`)).toBe(strip(rule(css, `.shadow-${token}`)));
  });

  it.each(['subtle', 'card', 'elevated', 'portrait', 'panel'])(
    'shadow-%s is warm and accepts a shadow color',
    (token) => {
      const body = rule(build([`shadow-${token}`]), `.shadow-${token}`);
      expect(body).toContain(`var(--tw-shadow-color, ${WARM}`);
    },
  );

  it.each(['inset-shadow-2xs', 'inset-shadow-xs', 'inset-shadow-sm'])('%s is warm', (cls) => {
    expect(rule(build([cls]), `.${cls}`)).toContain(WARM);
  });

  it("never emits Tailwind's black-alpha shadows for the scale", () => {
    const css = build([...Object.keys(scale), 'inset-shadow-2xs', 'inset-shadow-xs', 'inset-shadow-sm']);
    expect(css).not.toMatch(/rgb\(0 0 0 \/ 0\.\d+\)/);
  });
});
