import { describe, it, expect } from 'vitest';
import { plural } from '@/lib/utils';

describe('plural', () => {
  it('uses the singular for exactly one', () => {
    expect(plural(1, 'photo')).toBe('1 photo');
    expect(plural(1, 'day')).toBe('1 day');
  });

  it('uses the plural for zero and many', () => {
    expect(plural(0, 'photo')).toBe('0 photos');
    expect(plural(2, 'day')).toBe('2 days');
    expect(plural(48, 'photo')).toBe('48 photos');
  });

  it('accepts an irregular plural', () => {
    expect(plural(1, 'person', 'people')).toBe('1 person');
    expect(plural(3, 'person', 'people')).toBe('3 people');
  });
});
