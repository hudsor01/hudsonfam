import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { AUTH_COPY } from '@/lib/auth-errors';

const nav = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const authMocks = vi.hoisted(() => ({
  social: vi.fn(),
  signUpEmail: vi.fn(),
}));

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    signIn: { social: authMocks.social },
    signUp: { email: authMocks.signUpEmail },
  },
}));

const startInviteSignup = vi.hoisted(() => vi.fn());
vi.mock('@/app/(auth)/signup/actions', () => ({ startInviteSignup }));

import { SignupForm } from '@/app/(auth)/signup/signup-form';

const props = { token: 'tok', email: 'family@example.com', initialErrorCode: null };
const RAW = 'RAW_BA_MESSAGE';

beforeEach(() => {
  nav.push.mockReset();
  authMocks.social.mockReset().mockResolvedValue({ data: null, error: null });
  authMocks.signUpEmail.mockReset().mockResolvedValue({ data: {}, error: null });
  startInviteSignup.mockReset().mockResolvedValue({ ok: true });
});

afterEach(() => {
  cleanup();
});

function submit() {
  const form = screen.getByRole('button', { name: 'Create Account' }).closest('form');
  if (!form) throw new Error('form not found');
  fireEvent.submit(form);
}

function fill(name: string, password: string) {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
}

describe('SignupForm', () => {
  it('labels every input, including the read-only invite email', () => {
    render(<SignupForm {...props} />);
    expect(screen.getByLabelText('Name')).toHaveAttribute('autocomplete', 'name');
    const email = screen.getByLabelText('Email') as HTMLInputElement;
    expect(email.value).toBe('family@example.com');
    expect(email.readOnly).toBe(true);
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'new-password');
  });

  it('empty submit shows both required errors, sends nothing and focuses Name', async () => {
    render(<SignupForm {...props} />);
    submit();
    expect(await screen.findByText(AUTH_COPY.nameRequired)).toBeInTheDocument();
    expect(screen.getByText(AUTH_COPY.passwordRequired)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus());
    expect(startInviteSignup).not.toHaveBeenCalled();
    expect(authMocks.signUpEmail).not.toHaveBeenCalled();
  });

  it('states the password rule up front and ties it to the input (WR-C07)', async () => {
    render(<SignupForm {...props} />);
    const password = screen.getByLabelText('Password');
    const hint = screen.getByText('At least 8 characters.');
    expect(hint).toHaveAttribute('id', 'signup-password-hint');
    expect(hint).toHaveClass('text-muted-foreground');
    expect(password).toHaveAttribute('aria-describedby', 'signup-password-hint');

    fill('Jane Hudson', 'short');
    submit();
    const msg = await screen.findByText(AUTH_COPY.passwordTooShort);
    expect(password).toHaveAttribute('aria-describedby', msg.id);
    expect(screen.queryByText('At least 8 characters.')).toBeNull();
  });

  it('submits the trimmed name (IN-C02)', async () => {
    render(<SignupForm {...props} />);
    fill('  Bob Hudson  ', 'password123');
    submit();
    await waitFor(() => expect(authMocks.signUpEmail).toHaveBeenCalledTimes(1));
    expect(authMocks.signUpEmail).toHaveBeenCalledWith({
      name: 'Bob Hudson',
      email: 'family@example.com',
      password: 'password123',
    });
  });

  it('a short password shows only the too-short error', async () => {
    render(<SignupForm {...props} />);
    fill('Jane Hudson', 'short');
    submit();
    expect(await screen.findByText(AUTH_COPY.passwordTooShort)).toBeInTheDocument();
    expect(screen.queryByText(AUTH_COPY.nameRequired)).not.toBeInTheDocument();
    expect(authMocks.signUpEmail).not.toHaveBeenCalled();
  });

  it('success claims the invite first, then signs up and navigates to verify', async () => {
    render(<SignupForm {...props} />);
    fill('Jane Hudson', 'password123');
    submit();
    await waitFor(() =>
      expect(nav.push).toHaveBeenCalledWith('/verify?email=' + encodeURIComponent('family@example.com')),
    );
    expect(startInviteSignup).toHaveBeenCalledWith('tok');
    expect(startInviteSignup.mock.invocationCallOrder[0]).toBeLessThan(
      authMocks.signUpEmail.mock.invocationCallOrder[0],
    );
    expect(authMocks.signUpEmail).toHaveBeenCalledWith({
      name: 'Jane Hudson',
      email: 'family@example.com',
      password: 'password123',
    });
  });

  it('a server PASSWORD_TOO_SHORT shows under Password and clears when the password changes', async () => {
    authMocks.signUpEmail.mockResolvedValue({
      data: null,
      error: { code: 'PASSWORD_TOO_SHORT', message: RAW },
    });
    const { container } = render(<SignupForm {...props} />);
    fill('Jane Hudson', 'password123');
    submit();
    expect(await screen.findByText(AUTH_COPY.passwordTooShort)).toBeInTheDocument();
    expect(container.textContent).not.toContain(RAW);
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password1234' } });
    await waitFor(() =>
      expect(screen.queryByText(AUTH_COPY.passwordTooShort)).not.toBeInTheDocument(),
    );
  });

  it('a refusal code swaps in the refusal view', async () => {
    startInviteSignup.mockResolvedValue({ ok: false, code: 'INVITE_USED' });
    render(<SignupForm {...props} />);
    fill('Jane Hudson', 'password123');
    submit();
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Create Account' })).not.toBeInTheDocument();
    expect(authMocks.signUpEmail).not.toHaveBeenCalled();
  });

  it('an unknown code shows the neutral failure, never the raw message', async () => {
    authMocks.signUpEmail.mockResolvedValue({
      data: null,
      error: { status: 500, code: 'SOMETHING', message: RAW },
    });
    const { container } = render(<SignupForm {...props} />);
    fill('Jane Hudson', 'password123');
    submit();
    // WR-C02: announced through the shared alert, not a bare paragraph.
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign up failed');
    expect(container.textContent).not.toContain(RAW);
  });

  it('a 429 shows the rate-limit alert', async () => {
    authMocks.signUpEmail.mockResolvedValue({
      data: null,
      error: { status: 429, code: 'TOO_MANY_REQUESTS', message: RAW },
    });
    render(<SignupForm {...props} />);
    fill('Jane Hudson', 'password123');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
  });

  it('a thrown call shows the connection alert', async () => {
    authMocks.signUpEmail.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<SignupForm {...props} />);
    fill('Jane Hudson', 'password123');
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.requestFailed);
  });

  it('Google runs the invite step first', async () => {
    render(<SignupForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));
    await waitFor(() => expect(authMocks.social).toHaveBeenCalled());
    expect(startInviteSignup.mock.invocationCallOrder[0]).toBeLessThan(
      authMocks.social.mock.invocationCallOrder[0],
    );
  });
});
