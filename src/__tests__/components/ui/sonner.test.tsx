import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import type { ToasterProps } from 'sonner';

const received: ToasterProps[] = [];
vi.mock('sonner', () => ({
  Toaster: (props: ToasterProps) => {
    received.push(props);
    return null;
  },
}));

import { Toaster } from '@/components/ui/sonner';

beforeEach(() => {
  received.length = 0;
});

describe('Toaster', () => {
  it('overrides sonner\'s unlayered black-alpha shadow with the warm theme shadow and a ring-token focus ring', () => {
    render(<Toaster />);
    const toast = received[0].toastOptions?.classNames?.toast ?? '';
    expect(toast.split(' ')).toEqual(
      expect.arrayContaining(['shadow-elevated!', 'focus-visible:ring-2', 'focus-visible:ring-ring']),
    );
  });

  it('merges caller toastOptions instead of dropping the theme classes', () => {
    render(
      <Toaster
        position="top-center"
        toastOptions={{ duration: 1000, classNames: { toast: 'w-full', title: 'font-serif' } }}
      />,
    );
    const { toastOptions, position, theme } = received[0];
    expect(position).toBe('top-center');
    expect(theme).toBe('light');
    expect(toastOptions?.duration).toBe(1000);
    expect(toastOptions?.classNames?.title).toBe('font-serif');
    expect(toastOptions?.classNames?.toast?.split(' ')).toEqual(
      expect.arrayContaining(['shadow-elevated!', 'w-full']),
    );
  });
});
