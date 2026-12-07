import { describe, it, expect } from 'vitest';
import { cn } from '@/lib/utils';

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
