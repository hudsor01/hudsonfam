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
    expect(button.className).toContain('text-foreground');
    expect(button.className).not.toContain('text-background');
  });

  it('hides the decorative logo from assistive tech', () => {
    render(<GoogleButton onClick={() => {}} />);
    const svg = screen.getByRole('button').querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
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
