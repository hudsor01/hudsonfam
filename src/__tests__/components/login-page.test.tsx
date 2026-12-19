import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { AUTH_COPY, unverifiedMessage } from '@/lib/auth-errors';

const mocks = vi.hoisted(() => ({
  signInEmail: vi.fn(),
  signInSocial: vi.fn(),
  push: vi.fn(),
  params: { value: '' },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(mocks.params.value),
}));

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    signIn: { email: mocks.signInEmail, social: mocks.signInSocial },
    sendVerificationEmail: vi.fn(),
  },
}));

import LoginPage from '@/app/(auth)/login/page';

beforeEach(() => {
  mocks.signInEmail.mockReset().mockResolvedValue({ data: {}, error: null });
  mocks.signInSocial.mockReset();
  mocks.push.mockReset();
  mocks.params.value = '';
});

afterEach(() => {
  cleanup();
});

function submit() {
  const form = screen.getByRole('button', { name: /^Sign In$|Signing in/ }).closest('form');
  if (!form) throw new Error('form not found');
  fireEvent.submit(form);
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
}

describe('LoginPage', () => {
  it('labels both fields and keeps placeholders and autocomplete', () => {
    render(<LoginPage />);
    const email = screen.getByLabelText('Email');
    const password = screen.getByLabelText('Password');
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('autocomplete', 'email');
    expect(email).toHaveAttribute('placeholder', 'Email');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    expect(password).toHaveAttribute('placeholder', 'Password');
  });

  it('empty submit shows both messages once, calls nothing and focuses email', async () => {
    render(<LoginPage />);
    submit();
    expect(await screen.findByText(AUTH_COPY.emailRequired)).toBeInTheDocument();
    expect(screen.getByText(AUTH_COPY.passwordRequired)).toBeInTheDocument();
    expect(screen.getAllByText(AUTH_COPY.emailRequired)).toHaveLength(1);
    expect(mocks.signInEmail).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveFocus());
  });

  it('invalid email ties the error to the input', async () => {
    render(<LoginPage />);
    fill('nope', 'secret');
    submit();
    const msg = await screen.findByText(AUTH_COPY.invalidEmail);
    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email.getAttribute('aria-describedby')).toContain(msg.id);
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });

  it('success signs in once and routes to the dashboard', async () => {
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/dashboard'));
    expect(mocks.signInEmail).toHaveBeenCalledTimes(1);
    expect(mocks.signInEmail).toHaveBeenCalledWith({ email: 'a@example.com', password: 'secret' });
  });

  it('submits the trimmed email (IN-C02)', async () => {
    render(<LoginPage />);
    fill('  a@example.com  ', 'secret');
    submit();
    await waitFor(() => expect(mocks.signInEmail).toHaveBeenCalledTimes(1));
    expect(mocks.signInEmail).toHaveBeenCalledWith({ email: 'a@example.com', password: 'secret' });
  });

  it('EMAIL_NOT_VERIFIED shows the unverified message and the resend control', async () => {
    mocks.signInEmail.mockResolvedValue({ data: null, error: { status: 403, code: 'EMAIL_NOT_VERIFIED' } });
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(unverifiedMessage('a@example.com'));
    expect(screen.getByRole('button', { name: /resend/i })).toBeInTheDocument();
  });

  it('BANNED_USER shows the banned copy', async () => {
    mocks.signInEmail.mockResolvedValue({ data: null, error: { status: 403, code: 'BANNED_USER' } });
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.banned);
  });

  it('429 shows the rate-limit copy', async () => {
    mocks.signInEmail.mockResolvedValue({ data: null, error: { status: 429, code: 'TOO_MANY_REQUESTS' } });
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
  });

  it('a thrown call shows requestFailed', async () => {
    mocks.signInEmail.mockRejectedValue(new Error('network'));
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.requestFailed);
  });

  it('any other error shows "Sign in failed"', async () => {
    mocks.signInEmail.mockResolvedValue({ data: null, error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' } });
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    // WR-C02: announced through the shared alert, not a bare paragraph.
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign in failed');
  });

  it('server INVALID_EMAIL is a field error on Email, not "Sign in failed" (WR-C01)', async () => {
    mocks.signInEmail.mockResolvedValue({ data: null, error: { status: 400, code: 'INVALID_EMAIL' } });
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    const msg = await screen.findByText(AUTH_COPY.invalidEmail);
    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email.getAttribute('aria-describedby')).toContain(msg.id);
    expect(screen.queryByText('Sign in failed')).toBeNull();
    await waitFor(() => expect(email).toHaveFocus());
    fireEvent.change(email, { target: { value: 'b@example.com' } });
    expect(screen.queryByText(AUTH_COPY.invalidEmail)).toBeNull();
  });

  it('rejects an address the server would reject before calling it (WR-C01)', async () => {
    render(<LoginPage />);
    fill('a@b.c', 'secret');
    submit();
    expect(await screen.findByText(AUTH_COPY.invalidEmail)).toBeInTheDocument();
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });

  it('Google sign-in clears a stale "Sign in failed" (IN-C03)', async () => {
    mocks.signInEmail.mockResolvedValue({ data: null, error: { status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' } });
    mocks.signInSocial.mockResolvedValue({ data: null, error: { status: 400, code: 'X' } });
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    expect(await screen.findByText('Sign in failed')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /google/i }));
    expect(await screen.findByText(AUTH_COPY.googleFailed)).toBeInTheDocument();
    expect(screen.queryByText('Sign in failed')).toBeNull();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('?reason=banned renders the banned alert on load', () => {
    mocks.params.value = 'reason=banned';
    render(<LoginPage />);
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.banned);
  });

  it('pending state reads "Signing in..." and is disabled', async () => {
    mocks.signInEmail.mockReturnValue(new Promise(() => {}));
    render(<LoginPage />);
    fill('a@example.com', 'secret');
    submit();
    const btn = await screen.findByRole('button', { name: 'Signing in...' });
    expect(btn).toBeDisabled();
  });
});
