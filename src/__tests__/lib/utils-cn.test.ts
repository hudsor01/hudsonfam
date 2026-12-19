import { describe, it, expect } from 'vitest';
import { cn, photoLabel } from '@/lib/utils';

describe('cn: theme shadows from globals.css', () => {
  it.each(['card', 'elevated', 'subtle', 'portrait', 'panel'])('shadow-%s replaces a default shadow', (name) => {
    expect(cn('border shadow-xs', `shadow-${name}`)).toBe(`border shadow-${name}`);
  });

  it('later theme shadow wins over an earlier one', () => {
    expect(cn('shadow-card', 'shadow-elevated')).toBe('shadow-elevated');
  });

  it('theme shadows do not swallow unrelated classes', () => {
    expect(cn('shadow-subtle text-sm border-border')).toBe('shadow-subtle text-sm border-border');
  });
});

describe('photoLabel (IN-B05)', () => {
  it('uses the first non-blank candidate', () => {
    expect(photoLabel(['Beach day', 'A dog'], 3)).toBe('Beach day');
    expect(photoLabel(['', '  ', 'A dog'], 3)).toBe('A dog');
    expect(photoLabel([null, undefined, ' Lake '], 3)).toBe('Lake');
  });

  it('falls back to the position so untitled photos differ', () => {
    expect(photoLabel([null, ''], 4)).toBe('photo 4');
    expect(photoLabel([], 1)).toBe('photo 1');
  });

  it('cuts long text at a word boundary to about 40 characters', () => {
    const label = photoLabel(['Two adults and a child laughing on a beach at sunset'], 1);
    expect(label).toBe('Two adults and a child laughing on a…');
    expect(label.length).toBeLessThanOrEqual(41);
    expect(photoLabel(['x'.repeat(60)], 1)).toBe(`${'x'.repeat(40)}…`);
  });
});
