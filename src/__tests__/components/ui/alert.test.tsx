import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Alert, AlertDescription } from '@/components/ui/alert';

describe('Alert', () => {
  it('destructive variant uses the CLAUDE.md error pattern (red tint + red border)', () => {
    render(
      <Alert variant="destructive">
        <AlertDescription>Something failed</AlertDescription>
      </Alert>,
    );
    const classes = screen.getByRole('alert').className.split(/\s+/);
    for (const c of ['border', 'bg-destructive/10', 'border-destructive/25', 'text-destructive']) {
      expect(classes).toContain(c);
    }
    expect(classes).not.toContain('bg-card');
  });

  it('default variant keeps the neutral card look with the theme border', () => {
    render(<Alert>Note</Alert>);
    const classes = screen.getByRole('alert').className.split(/\s+/);
    expect(classes).toContain('bg-card');
    expect(classes.some((c) => c.startsWith('border-destructive'))).toBe(false);
  });
});
