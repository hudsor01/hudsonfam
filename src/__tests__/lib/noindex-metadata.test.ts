// @vitest-environment node
//
// D-05: auth, dashboard and utility pages are noindex, nofollow.
// D-01/D-03: public photo, recipe and memorial pages stay indexable.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const APP_DIR = path.resolve(process.cwd(), 'src/app');
const read = (rel: string) => fs.readFileSync(path.join(APP_DIR, rel), 'utf8');
const NOINDEX = /robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/;

describe('noindex metadata (D-05)', () => {
  it.each([
    '(auth)/layout.tsx',
    '(dashboard)/layout.tsx',
    '(public)/my-menu/page.tsx',
  ])('%s sets robots noindex, nofollow', (file) => {
    expect(read(file)).toMatch(NOINDEX);
  });

  it('(auth)/layout.tsx is a server component', () => {
    expect(read('(auth)/layout.tsx')).not.toMatch(/['"]use client['"]/);
  });

  it.each([
    '(public)/photos/page.tsx',
    '(public)/photos/[album]/page.tsx',
    '(public)/richard-hudson-sr/page.tsx',
    '(public)/recipes/page.tsx',
    '(public)/recipes/[slug]/page.tsx',
    '(public)/page.tsx',
    'layout.tsx',
  ])('%s is not noindexed (D-01, D-03)', (file) => {
    expect(read(file)).not.toMatch(/index:\s*false/);
  });
});
