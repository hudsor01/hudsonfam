import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { AUTH_COPY } from '@/lib/auth-errors';

const authMocks = vi.hoisted(() => ({
  requestPasswordReset: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/server', () => ({
  connection: async () => {},
}));

vi.mock('@/lib/auth-client', () => ({
  authClient: { requestPasswordReset: authMocks.requestPasswordReset },
}));

import ForgotPage from '@/app/(auth)/forgot/page';

const RATE_LIMITED = { data: null, error: { status: 429, code: 'TOO_MANY_REQUESTS', message: 'x' } };

beforeEach(() => {
  authMocks.requestPasswordReset.mockReset().mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  cleanup();
});

function fillAndSubmit(fields: Record<string, string>, submitName: string) {
  for (const [placeholder, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
  }
  const form = screen.getByRole('button', { name: submitName }).closest('form');
  if (!form) throw new Error('form not found');
  fireEvent.submit(form);
}

describe('ForgotPage', () => {
  it('shows the sent state for a 2xx, focuses the heading and requests with redirectTo', async () => {
    render(<ForgotPage />);
    fillAndSubmit({ Email: 'a@example.com' }, 'Send Reset Link');

    const heading = await screen.findByRole('heading', { name: 'Check Your Email' });
    expect(heading).toHaveFocus();
    expect(
      screen.getByText(
        "If an account exists for a@example.com, we've sent a link to reset your password. It expires in 1 hour.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(authMocks.requestPasswordReset).toHaveBeenCalledWith({
      email: 'a@example.com',
      redirectTo: '/reset',
    });
  });

  it('requests with the trimmed email (IN-C02)', async () => {
    render(<ForgotPage />);
    fillAndSubmit({ Email: '  a@example.com  ' }, 'Send Reset Link');
    await waitFor(() => expect(authMocks.requestPasswordReset).toHaveBeenCalledTimes(1));
    expect(authMocks.requestPasswordReset).toHaveBeenCalledWith({
      email: 'a@example.com',
      redirectTo: '/reset',
    });
  });

  it('shows the rate-limit alert on a 429 and stays on the form with the email kept', async () => {
    authMocks.requestPasswordReset.mockResolvedValue(RATE_LIMITED);
    render(<ForgotPage />);
    fillAndSubmit({ Email: 'a@example.com' }, 'Send Reset Link');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
    expect(screen.queryByText('Check Your Email')).not.toBeInTheDocument();
    expect((screen.getByPlaceholderText('Email') as HTMLInputElement).value).toBe('a@example.com');
  });

  it.each([
    ['400 status', { status: 400, code: 'VALIDATION_ERROR' }, AUTH_COPY.invalidEmail],
    ['INVALID_EMAIL code', { status: 422, code: 'INVALID_EMAIL' }, AUTH_COPY.invalidEmail],
    ['500 status', { status: 500, code: 'X' }, AUTH_COPY.sendFailed],
    ['403 status', { status: 403, code: 'FORBIDDEN' }, AUTH_COPY.sendFailed],
  ])('shows an honest error for %s and never the sent state', async (_label, error, copy) => {
    authMocks.requestPasswordReset.mockResolvedValue({ data: null, error });
    render(<ForgotPage />);
    fillAndSubmit({ Email: 'a@example.com' }, 'Send Reset Link');

    expect(await screen.findByRole('alert')).toHaveTextContent(copy);
    expect(screen.queryByText('Check Your Email')).not.toBeInTheDocument();
  });

  it('shows sendFailed when the call throws', async () => {
    authMocks.requestPasswordReset.mockRejectedValue(new Error('network'));
    render(<ForgotPage />);
    fillAndSubmit({ Email: 'a@example.com' }, 'Send Reset Link');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.sendFailed);
    expect(screen.queryByText('Check Your Email')).not.toBeInTheDocument();
  });

  it('clears the alert on the next submit and a later 2xx shows the sent state', async () => {
    authMocks.requestPasswordReset.mockResolvedValueOnce(RATE_LIMITED);
    render(<ForgotPage />);
    fillAndSubmit({ Email: 'a@example.com' }, 'Send Reset Link');
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    fillAndSubmit({ Email: 'a@example.com' }, 'Send Reset Link');
    expect(await screen.findByText('Check Your Email')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('empty or malformed email: inline themed error, no request', async () => {
    render(<ForgotPage />);
    const form = screen.getByRole('button', { name: 'Send Reset Link' }).closest('form');
    expect(form).toHaveAttribute('novalidate');
    fillAndSubmit({}, 'Send Reset Link');
    expect(await screen.findByText(AUTH_COPY.emailRequired)).toBeInTheDocument();
    fillAndSubmit({ Email: 'not-an-email' }, 'Send Reset Link');
    expect(await screen.findByText(AUTH_COPY.invalidEmail)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Email')).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(screen.getByPlaceholderText('Email')).toHaveFocus());
    expect(authMocks.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('labels the email field and focuses it after an empty submit (QUAL-06)', async () => {
    render(<ForgotPage />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('type', 'email');
    const form = screen.getByRole('button', { name: 'Send Reset Link' }).closest('form');
    if (!form) throw new Error('form not found');
    fireEvent.submit(form);
    const msg = await screen.findByText(AUTH_COPY.emailRequired);
    expect(screen.getAllByText(AUTH_COPY.emailRequired)).toHaveLength(1);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toContain(msg.id);
    await waitFor(() => expect(input).toHaveFocus());
    expect(authMocks.requestPasswordReset).not.toHaveBeenCalled();
  });
});
