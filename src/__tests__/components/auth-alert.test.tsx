import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AuthAlert } from '@/app/(auth)/auth-alert';

afterEach(cleanup);

describe('AuthAlert', () => {
  it('defaults to the error variant', () => {
    render(<AuthAlert message="x" />);
    const el = screen.getByRole('alert');
    expect(el).toHaveClass('bg-destructive/10', 'border-destructive/25', 'text-destructive');
    expect(el).toHaveClass('rounded-lg', 'px-4', 'py-4', 'text-sm', 'mb-4', 'flex', 'gap-2');
    expect(el.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders the success variant as a status region', () => {
    render(<AuthAlert message="x" variant="success" />);
    const el = screen.getByRole('status');
    expect(el).toHaveClass('bg-success/10', 'border-success/25');
    expect(el).toHaveClass('rounded-lg', 'px-4', 'py-4', 'text-sm', 'mb-4', 'flex', 'gap-2');
    expect(el.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('success text uses foreground for AA contrast; the icon carries the color', () => {
    render(<AuthAlert message="x" variant="success" />);
    const el = screen.getByRole('status');
    expect(el).toHaveClass('bg-success/10', 'border-success/25', 'text-foreground');
    expect(el).not.toHaveClass('text-success');
    expect(el.querySelector('svg')).toHaveClass('text-success');
  });
});
