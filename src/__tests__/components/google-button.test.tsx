import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GoogleButton } from '@/app/(auth)/google-button';

describe('GoogleButton', () => {
  it('is a shadcn outline button with theme-token colors (readable on the cream card)', () => {
    render(<GoogleButton onClick={() => {}} />);
    const button = screen.getByRole('button', { name: 'Continue with Google' });
    expect(button).toHaveAttribute('data-slot', 'button');
    expect(button).toHaveAttribute('data-variant', 'outline');
    expect(button).toHaveAttribute('type', 'button');
    const classes = button.className.split(/\s+/);
    // Theme tokens only (globals.css): surface, text, border, warm shadow, hover.
    for (const c of ['bg-card', 'text-card-foreground', 'border-border', 'shadow-subtle', 'hover:bg-secondary', 'hover:text-secondary-foreground', 'rounded-lg']) {
      expect(classes).toContain(c);
    }
    // shadcn outline defaults that must not leak through the merge.
    for (const c of ['shadow-xs', 'bg-background', 'hover:bg-accent', 'hover:text-accent-foreground', 'text-background']) {
      expect(classes).not.toContain(c);
    }
  });

  it('hides the decorative logo from assistive tech', () => {
    render(<GoogleButton onClick={() => {}} />);
    const svg = screen.getByRole('button').querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });

  it('colors the logo with the globals.css Google brand tokens, never inline hex', () => {
    render(<GoogleButton onClick={() => {}} />);
    const paths = [...screen.getByRole('button').querySelectorAll('path')];
    expect(paths.map((p) => p.getAttribute('class'))).toEqual([
      'fill-google-blue',
      'fill-google-green',
      'fill-google-yellow',
      'fill-google-red',
    ]);
    for (const p of paths) expect(p.hasAttribute('fill')).toBe(false);
  });

  it('calls onClick and respects disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<GoogleButton onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<GoogleButton onClick={onClick} disabled />);
    expect(screen.getByRole('button')).toBeDisabled();
  });
});
