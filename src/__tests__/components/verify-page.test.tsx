import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { AUTH_COPY } from '@/lib/auth-errors';

const nav = vi.hoisted(() => ({ params: new URLSearchParams() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => nav.params,
}));

const authMocks = vi.hoisted(() => ({ sendVerificationEmail: vi.fn() }));

vi.mock('@/lib/auth-client', () => ({
  authClient: { sendVerificationEmail: authMocks.sendVerificationEmail },
}));

import VerifyPage from '@/app/(auth)/verify/page';

function renderVerify(query = 'email=kid%40example.com') {
  nav.params = new URLSearchParams(query);
  return render(<VerifyPage />);
}

function elapse(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  authMocks.sendVerificationEmail.mockReset().mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('VerifyPage', () => {
  it('shows the address, lifetime, spam hint, disabled countdown and back link', () => {
    renderVerify();
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(
      screen.getByText('We sent a link to kid@example.com. Open that email and tap the link to finish. It works for 24 hours.'),
    ).toBeInTheDocument();
    expect(screen.getByText("Can't find it? Check your spam folder.")).toBeInTheDocument();
    const button = screen.getByRole('button', { name: /Resend in\s*60\s*s/ });
    expect(button).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
  });

  it('without an email shows the generic sentence and no resend button', () => {
    renderVerify('');
    expect(
      screen.getByText('We sent you a link. Open that email and tap the link to finish. It works for 24 hours.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('enables resend after 60 s and announces it politely only then', () => {
    const { container } = renderVerify();
    // The resend control's own sr-only region (the page's status region is separate).
    const live = container.querySelector('.sr-only[aria-live="polite"]');
    expect(live).not.toBeNull();
    expect(live).toHaveTextContent('');
    elapse(30_000);
    expect(live).toHaveTextContent('');
    elapse(30_000);
    const button = screen.getByRole('button', { name: 'Resend verification email' });
    expect(button).toBeEnabled();
    expect(live).toHaveTextContent('You can resend now');
  });

  it('resend success calls the client, shows the status and restarts the cooldown', async () => {
    renderVerify();
    elapse(60_000);
    // WR-C08: the polite region exists, empty, before the result arrives.
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));
    expect(screen.getByRole('button', { name: 'Sending...' })).toBeDisabled();

    expect(await screen.findByText(AUTH_COPY.resent)).toBeInTheDocument();
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent(AUTH_COPY.resent);
    expect(authMocks.sendVerificationEmail).toHaveBeenCalledWith({
      email: 'kid@example.com',
      callbackURL: '/dashboard',
    });
    expect(screen.getByRole('button', { name: /Resend in\s*60\s*s/ })).toBeDisabled();
  });

  it('a 429 shows the rate-limit alert and restarts the cooldown', async () => {
    authMocks.sendVerificationEmail.mockResolvedValue({
      data: null,
      error: { status: 429, code: 'TOO_MANY_REQUESTS', message: 'x' },
    });
    renderVerify();
    elapse(60_000);
    fireEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
    expect(screen.getByRole('button', { name: /Resend in\s*60\s*s/ })).toBeDisabled();
  });

  it('other errors show sendFailed and never the raw message', async () => {
    authMocks.sendVerificationEmail.mockResolvedValue({
      data: null,
      error: { status: 500, code: 'BOOM', message: 'raw provider detail' },
    });
    const { container } = renderVerify();
    elapse(60_000);
    fireEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.sendFailed);
    expect(container.textContent).not.toContain('raw provider detail');
  });

  it('a thrown call shows sendFailed', async () => {
    authMocks.sendVerificationEmail.mockRejectedValue(new Error('network down'));
    const { container } = renderVerify();
    elapse(60_000);
    fireEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.sendFailed);
    expect(container.textContent).not.toContain('network down');
  });
});
