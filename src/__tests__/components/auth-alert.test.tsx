import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AuthAlert, AuthAlerts } from '@/app/(auth)/auth-alert';

afterEach(cleanup);

describe('AuthAlert', () => {
  it('renders the error alert', () => {
    render(<AuthAlert message="x" />);
    const el = screen.getByRole('alert');
    expect(el).toHaveClass('bg-destructive/10', 'border-destructive/25', 'text-destructive');
    expect(el).toHaveClass('rounded-lg', 'px-4', 'py-4', 'text-sm', 'mb-4', 'flex', 'gap-2');
    expect(el.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('AuthAlerts', () => {
  it('keeps an empty polite status region mounted when there is no alert', () => {
    render(<AuthAlerts alert={null} />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders success inside the persistent status region, not as an alert', () => {
    render(<AuthAlerts alert={{ message: 'x', variant: 'success' }} />);
    const box = screen.getByText('x').parentElement!;
    expect(screen.getByRole('status')).toContainElement(box);
    expect(box).toHaveClass('bg-success/10', 'border-success/25');
    expect(box).toHaveClass('rounded-lg', 'px-4', 'py-4', 'text-sm', 'mb-4', 'flex', 'gap-2');
    expect(box.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('success text uses foreground for AA contrast; the icon carries the color', () => {
    render(<AuthAlerts alert={{ message: 'x', variant: 'success' }} />);
    const box = screen.getByText('x').parentElement!;
    expect(box).toHaveClass('bg-success/10', 'border-success/25', 'text-foreground');
    expect(box).not.toHaveClass('text-success');
    expect(box.querySelector('svg')).toHaveClass('text-success');
  });

  it('swaps content inside the same status node (WR-C08)', () => {
    const { rerender } = render(<AuthAlerts alert={null} />);
    const region = screen.getByRole('status');
    rerender(<AuthAlerts alert={{ message: 'sent', variant: 'success' }} />);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('sent');
    rerender(<AuthAlerts alert={{ message: 'nope', variant: 'error' }} />);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toBeEmptyDOMElement();
    expect(screen.getByRole('alert')).toHaveTextContent('nope');
  });
});
