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

// The app's own `@layer base { ... }` block (the last one; the first is preflight).
function appBaseLayer(css: string): string {
  const start = css.lastIndexOf('@layer base {');
  expect(start).toBeGreaterThan(css.indexOf('@layer base {'));
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error('unterminated @layer base');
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

  it('defaults outlines to the ring token at 50%', () => {
    const base = appBaseLayer(build([]));
    expect(base).toMatch(/\* \{\s*outline-color: var\(--ring\);/);
    expect(base).toContain('color-mix(in oklab, var(--ring) 50%, transparent)');
  });

  it('sets body surface/text from theme tokens and restores the pointer cursor on buttons', () => {
    const base = appBaseLayer(build([]));
    expect(base).toMatch(/body \{\s*background-color: var\(--background\);\s*color: var\(--foreground\);/);
    expect(base).toMatch(/button:not\(:disabled\), \[role="button"\]:not\(:disabled\) \{\s*cursor: pointer;/);
  });

  it('keeps explicit border utilities in the utilities layer so they still override the base default', () => {
    const css = build(['border-destructive/25']);
    expect(css.indexOf('.border-destructive\\/25')).toBeGreaterThan(css.indexOf('@layer utilities'));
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
