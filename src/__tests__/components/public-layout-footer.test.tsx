// Public layout footer backlink. Replaces the prod-readiness backlink source
// scan (QUAL-01, D-10); nav-footer.test.tsx is unchanged.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

// UserNav calls authClient.useSession(), which is out of scope here.
vi.mock('@/components/public/user-nav', () => ({ UserNav: () => null }));

import PublicLayout from '@/app/(public)/layout';

describe('public layout footer', () => {
  it('renders children and a single safe Hudson Digital Solutions link', () => {
    render(
      <PublicLayout>
        <p>child</p>
      </PublicLayout>,
    );

    expect(screen.getByText('child')).toBeTruthy();
    const links = within(screen.getByRole('contentinfo')).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toBe('Hudson Digital Solutions');
    expect(links[0].getAttribute('href')).toBe('https://hudsondigitalsolutions.com');
    expect(links[0].getAttribute('target')).toBe('_blank');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
  });
});
