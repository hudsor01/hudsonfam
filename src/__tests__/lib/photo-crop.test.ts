import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.tsx') && !f.startsWith('__tests__'))
  .map((f) => ({ f, code: readFileSync(join('src', f), 'utf8') }))
  .filter(({ code }) => /\bphoto-crop\b/.test(code));

describe('photo-crop', () => {
  // Without it the crop is measured against the window, and very tall photos lose their faces.
  it.each(files)('has an @container box for each photo in $f', ({ code }) => {
    for (const { index } of code.matchAll(/\bphoto-crop\b/g)) {
      expect(code.slice(Math.max(0, index - 800), index)).toMatch(/["'`]@container /);
    }
  });

  it('is used', () => expect(files.length).toBeGreaterThan(0));
});
