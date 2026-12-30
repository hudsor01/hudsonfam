// @vitest-environment node
// FIX-06: a recipe written as one paragraph shows as steps, every word kept.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { toSteps } from '@/lib/recipe-steps';

describe('toSteps', () => {
  it('puts each sentence of a single paragraph in its own step', () => {
    expect(toSteps(['Cream butter. Add sugar (page 162). Bake!'])).toEqual([
      'Cream butter.',
      'Add sugar (page 162).',
      'Bake!',
    ]);
  });

  it('keeps servings, sandwich counts and "No. 2 can" with their sentence', () => {
    expect(toSteps(['Use one No. 2 can of apricots. Freeze. Servings, 6.'])).toEqual([
      'Use one No. 2 can of apricots.',
      'Freeze. Servings, 6.',
    ]);
    expect(toSteps(['Spread on bread. 18 sandwiches.'])).toEqual(['Spread on bread. 18 sandwiches.']);
  });

  it('leaves recipes that already have steps, or none, alone', () => {
    expect(toSteps(['Mix. Stir.', 'Bake.'])).toEqual(['Mix. Stir.', 'Bake.']);
    expect(toSteps([])).toEqual([]);
  });

  it('loses no word in any recipe', () => {
    const dir = path.join(process.cwd(), 'content/recipes');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mdx') && !f.startsWith('_'));
    let split = 0;
    for (const file of files) {
      const written: string[] = matter(fs.readFileSync(path.join(dir, file), 'utf8')).data.instructions ?? [];
      const steps = toSteps(written);
      expect(steps.join(' '), file).toBe(written.join(' '));
      expect(steps.every((s) => s.trim() === s && s.length > 0), file).toBe(true);
      if (steps.length > written.length) split++;
    }
    expect(files.length).toBeGreaterThanOrEqual(1000);
    expect(split).toBeGreaterThan(700);
  });
});
