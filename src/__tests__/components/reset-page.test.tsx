import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { AUTH_COPY } from '@/lib/auth-errors';

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  params: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => nav.params,
}));

vi.mock('next/server', () => ({
  connection: async () => {},
}));

const authMocks = vi.hoisted(() => ({
  resetPassword: vi.fn(),
}));

vi.mock('@/lib/auth-client', () => ({
  authClient: { resetPassword: authMocks.resetPassword },
}));

import ResetPage from '@/app/(auth)/reset/page';

const RAW = 'RAW_BA_MESSAGE';

beforeEach(() => {
  nav.push.mockReset();
  nav.params = new URLSearchParams();
  authMocks.resetPassword.mockReset().mockResolvedValue({ data: {}, error: null });
});

afterEach(() => {
  cleanup();
});

function renderReset(query = '') {
  nav.params = new URLSearchParams(query);
  return render(<ResetPage />);
}

function submit(password = 'password123') {
  fireEvent.change(screen.getByPlaceholderText('New password'), { target: { value: password } });
  const form = screen.getByRole('button', { name: 'Set Password' }).closest('form');
  if (!form) throw new Error('form not found');
  fireEvent.submit(form);
}

function expectExpired() {
  expect(screen.getByRole('heading', { name: 'Link expired' })).toBeInTheDocument();
  expect(screen.getByText(AUTH_COPY.resetLinkInvalid)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/forgot');
  expect(screen.queryByPlaceholderText('New password')).not.toBeInTheDocument();
}

describe('ResetPage', () => {
  it('shows the expired state without a token', () => {
    renderReset();
    expectExpired();
  });

  it('shows the expired state for a token with ?error=INVALID_TOKEN', () => {
    renderReset('token=abc&error=INVALID_TOKEN');
    expectExpired();
  });

  it('shows the form with the Google subtitle, helper and password attributes', () => {
    renderReset('token=abc');
    expect(screen.getByRole('heading', { name: 'New Password' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Choose a password for your account. If you signed in with Google, this adds a password too.',
      ),
    ).toBeInTheDocument();
    const input = screen.getByPlaceholderText('New password') as HTMLInputElement;
    expect(input.minLength).toBe(8);
    expect(input.autocomplete).toBe('new-password');
    // WR-C07: the rule is tied to the input and readable (muted-foreground, not text-dim).
    const hint = screen.getByText('At least 8 characters.');
    expect(hint).toHaveAttribute('id', 'reset-password-hint');
    expect(hint).toHaveClass('text-muted-foreground');
    expect(hint).not.toHaveClass('text-text-dim');
    expect(input).toHaveAttribute('aria-describedby', 'reset-password-hint');
  });

  it('INVALID_TOKEN on submit swaps to the expired state with focus on the heading', async () => {
    authMocks.resetPassword.mockResolvedValue({
      data: null,
      error: { code: 'INVALID_TOKEN', message: RAW },
    });
    const { container } = renderReset('token=abc');
    submit();

    const heading = await screen.findByRole('heading', { name: 'Link expired' });
    await waitFor(() => expect(heading).toHaveFocus());
    expectExpired();
    expect(container.textContent).not.toContain(RAW);
  });

  it('PASSWORD_TOO_SHORT shows inline copy', async () => {
    authMocks.resetPassword.mockResolvedValue({
      data: null,
      error: { code: 'PASSWORD_TOO_SHORT', message: RAW },
    });
    const { container } = renderReset('token=abc');
    submit();

    expect(await screen.findByText(AUTH_COPY.passwordTooShort)).toBeInTheDocument();
    expect(container.textContent).not.toContain(RAW);
  });

  it('PASSWORD_TOO_LONG shows inline copy', async () => {
    authMocks.resetPassword.mockResolvedValue({
      data: null,
      error: { code: 'PASSWORD_TOO_LONG', message: RAW },
    });
    renderReset('token=abc');
    submit();

    expect(await screen.findByText(AUTH_COPY.passwordTooLong)).toBeInTheDocument();
  });

  it('a 429 shows the rate-limit alert', async () => {
    authMocks.resetPassword.mockResolvedValue({
      data: null,
      error: { status: 429, code: 'TOO_MANY_REQUESTS', message: RAW },
    });
    const { container } = renderReset('token=abc');
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
    expect(container.textContent).not.toContain(RAW);
  });

  it('any other error shows the generic alert, never the raw message', async () => {
    authMocks.resetPassword.mockResolvedValue({
      data: null,
      error: { status: 500, code: 'SOMETHING', message: RAW },
    });
    const { container } = renderReset('token=abc');
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Try again.');
    expect(container.textContent).not.toContain(RAW);
  });

  it('a thrown call shows the generic alert', async () => {
    authMocks.resetPassword.mockRejectedValue(new Error(RAW));
    const { container } = renderReset('token=abc');
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Try again.');
    expect(container.textContent).not.toContain(RAW);
  });

  it('success calls resetPassword and routes to /login?reset=1', async () => {
    renderReset('token=abc');
    submit('newpassword1');

    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/login?reset=1'));
    expect(authMocks.resetPassword).toHaveBeenCalledWith({ newPassword: 'newpassword1', token: 'abc' });
  });

  it('short password: inline themed error, no browser bubble, no request, field focused', async () => {
    renderReset('token=abc');
    const form = screen.getByRole('button', { name: 'Set Password' }).closest('form');
    expect(form).toHaveAttribute('novalidate');
    submit('abc');
    const input = screen.getByPlaceholderText('New password');
    expect(await screen.findByText(AUTH_COPY.passwordTooShort)).toHaveAttribute('id', 'reset-password-error');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'reset-password-error');
    expect(input).toHaveClass('border-destructive');
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.queryByText('At least 8 characters.')).not.toBeInTheDocument();
    expect(authMocks.resetPassword).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'abcd1234' } });
    await waitFor(() =>
      expect(screen.queryByText(AUTH_COPY.passwordTooShort)).not.toBeInTheDocument(),
    );
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText('At least 8 characters.')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-describedby', 'reset-password-hint');
  });

  it('labels the password input and an empty submit shows the required error and focuses it', async () => {
    renderReset('token=abc');
    const input = screen.getByLabelText('New password');
    expect(input).toHaveAttribute('autocomplete', 'new-password');
    expect(input).toHaveAttribute('placeholder', 'New password');
    const form = screen.getByRole('button', { name: 'Set Password' }).closest('form');
    if (!form) throw new Error('form not found');
    fireEvent.submit(form);
    expect(await screen.findByText(AUTH_COPY.passwordRequired)).toBeInTheDocument();
    await waitFor(() => expect(input).toHaveFocus());
    expect(authMocks.resetPassword).not.toHaveBeenCalled();
  });

  it('a server too-short error clears when the password changes', async () => {
    authMocks.resetPassword.mockResolvedValue({
      data: null,
      error: { code: 'PASSWORD_TOO_SHORT', message: RAW },
    });
    renderReset('token=abc');
    submit();
    expect(await screen.findByText(AUTH_COPY.passwordTooShort)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'password1234' } });
    await waitFor(() =>
      expect(screen.queryByText(AUTH_COPY.passwordTooShort)).not.toBeInTheDocument(),
    );
  });
});
