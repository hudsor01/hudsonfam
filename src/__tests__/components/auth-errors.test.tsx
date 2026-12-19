import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { AUTH_COPY, unverifiedMessage } from '@/lib/auth-errors';

// ---- mocks (hoisted) --------------------------------------------------------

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
  social: vi.fn(),
  signInEmail: vi.fn(),
  signUpEmail: vi.fn(),
  requestPasswordReset: vi.fn(),
  sendVerificationEmail: vi.fn(),
}));

vi.mock('@/lib/auth-client', () => ({
  authClient: {
    signIn: { social: authMocks.social, email: authMocks.signInEmail },
    signUp: { email: authMocks.signUpEmail },
    requestPasswordReset: authMocks.requestPasswordReset,
    sendVerificationEmail: authMocks.sendVerificationEmail,
  },
}));

const startInviteSignup = vi.hoisted(() => vi.fn());
vi.mock('@/app/(auth)/signup/actions', () => ({ startInviteSignup }));

const classifyInvite = vi.hoisted(() => vi.fn());
vi.mock('@/lib/invite', () => ({ classifyInvite }));

import LoginPage from '@/app/(auth)/login/page';
import SignupPage from '@/app/(auth)/signup/page';
import { SignupForm } from '@/app/(auth)/signup/signup-form';

const RATE_LIMITED = { data: null, error: { status: 429, code: 'TOO_MANY_REQUESTS', message: 'x' } };

// ---- helpers ----------------------------------------------------------------

let fetchSpy: MockInstance<typeof fetch>;

beforeEach(() => {
  nav.push.mockReset();
  nav.params = new URLSearchParams();
  authMocks.social.mockReset().mockResolvedValue({ data: null, error: null });
  authMocks.signInEmail.mockReset().mockResolvedValue({ data: {}, error: null });
  authMocks.signUpEmail.mockReset().mockResolvedValue({ data: {}, error: null });
  authMocks.requestPasswordReset.mockReset().mockResolvedValue({ data: {}, error: null });
  startInviteSignup.mockReset().mockResolvedValue({ ok: true });
  classifyInvite.mockReset();
  fetchSpy = vi.spyOn(globalThis, 'fetch');
});

afterEach(() => {
  const validateCalls = fetchSpy.mock.calls.filter(([input]) =>
    String(input instanceof Request ? input.url : input).includes('/api/invite/validate'),
  );
  expect(validateCalls).toHaveLength(0);
  fetchSpy.mockRestore();
  cleanup();
});

function renderLogin(query = '') {
  nav.params = new URLSearchParams(query);
  return render(<LoginPage />);
}

async function renderSignup(searchParams: { token?: string; error?: string }) {
  return render(await SignupPage({ searchParams: Promise.resolve(searchParams) }));
}

/** UI-SPEC /signup "Used / expired": alert plus Sign in link; form and Google button hidden. */
function expectRefusalView() {
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  expect(screen.queryByRole('button', { name: 'Create Account' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Continue with Google/ })).not.toBeInTheDocument();
  expect(screen.queryByPlaceholderText('Password')).not.toBeInTheDocument();
}

function fillAndSubmit(fields: Record<string, string>, submitName: string) {
  for (const [placeholder, value] of Object.entries(fields)) {
    fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } });
  }
  const form = screen.getByRole('button', { name: submitName }).closest('form');
  if (!form) throw new Error('form not found');
  fireEvent.submit(form);
}

// ---- /login -----------------------------------------------------------------

describe('LoginPage', () => {

  it('empty fields: inline themed errors, no browser bubble, no request', async () => {
    renderLogin();
    const form = screen.getByRole('button', { name: 'Sign In' }).closest('form');
    expect(form).toHaveAttribute('novalidate');
    fillAndSubmit({}, 'Sign In');
    expect(await screen.findByText(AUTH_COPY.emailRequired)).toBeInTheDocument();
    expect(screen.getByText(AUTH_COPY.passwordRequired)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByPlaceholderText('Email')).toHaveFocus());
    expect(screen.getByPlaceholderText('Password')).toHaveAttribute('aria-describedby', 'login-password-error');
    expect(authMocks.signInEmail).not.toHaveBeenCalled();
  });
  it('renders the invite-only alert for ?error=INVITE_REQUIRED', () => {
    renderLogin('error=INVITE_REQUIRED');
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.inviteOnly);
  });

  it.each(['unable_to_create_user', 'access_denied', 'state_mismatch', 'email_not_verified'])(
    'maps unmapped code %s to the Google failure copy and never shows the raw code',
    (code) => {
      const { container } = renderLogin(`error=${code}`);
      expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.googleFailed);
      expect(container.textContent).not.toContain(code);
    },
  );

  it('maps account_not_linked to the verify-first copy', () => {
    renderLogin('error=account_not_linked');
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.verifyFirstGoogle);
  });

  it.each(['TOKEN_EXPIRED', 'INVALID_TOKEN'])('maps %s to the verification-link copy', (code) => {
    renderLogin(`error=${code}`);
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.verifyLinkInvalid);
  });

  it('shows the password-updated notice for ?reset=1', () => {
    renderLogin('reset=1');
    expect(screen.getByRole('status')).toHaveTextContent(AUTH_COPY.passwordUpdated);
  });

  it('shows the email-verified notice for ?verified=1', () => {
    renderLogin('verified=1');
    expect(screen.getByRole('status')).toHaveTextContent(AUTH_COPY.emailVerified);
  });

  it('shows the unverified alert with a resend control on EMAIL_NOT_VERIFIED', async () => {
    authMocks.signInEmail.mockResolvedValue({
      data: null,
      error: { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' },
    });
    const { container } = renderLogin();
    fillAndSubmit({ Email: 'a@example.com', Password: 'password123' }, 'Sign In');

    expect(await screen.findByRole('alert')).toHaveTextContent(unverifiedMessage('a@example.com'));
    const resend = screen.getByRole('button', { name: /Resend in/ });
    expect(resend).toBeDisabled();
    expect(screen.queryByText('Sign in failed')).not.toBeInTheDocument();
    expect(container.textContent).not.toContain('Email not verified');
  });

  it('renders the banned alert for ?reason=banned', () => {
    renderLogin('reason=banned');
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.banned);
  });

  it('renders the banned alert for ?error=BANNED_USER', () => {
    renderLogin('error=BANNED_USER');
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.banned);
  });

  it('renders no alert without params', () => {
    renderLogin();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('passes an absolute errorCallbackURL on this origin (/login) to Google sign-in', async () => {
    expect(window.location.origin).toMatch(/^https?:\/\/[^/]+$/);
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));
    await waitFor(() =>
      expect(authMocks.social).toHaveBeenCalledWith({
        provider: 'google',
        callbackURL: '/dashboard',
        errorCallbackURL: `${window.location.origin}/login`,
      }),
    );
  });

  it('a network failure on email sign-in shows the connection alert and re-enables the button', async () => {
    authMocks.signInEmail.mockRejectedValue(new TypeError('Failed to fetch'));
    renderLogin();
    fillAndSubmit({ Email: 'a@b.com', Password: 'password123' }, 'Sign In');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.requestFailed);
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled();
  });

  it('a non-429 failure to start Google sign-in shows the Google-failed alert', async () => {
    authMocks.social.mockResolvedValue({ data: null, error: { status: 500, code: 'X', message: 'RAW' } });
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.googleFailed);
  });

  it('a network failure on Google sign-in shows the connection alert', async () => {
    authMocks.social.mockRejectedValue(new TypeError('Failed to fetch'));
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.requestFailed);
  });

  it('shows the banned alert when email sign-in returns BANNED_USER', async () => {
    authMocks.signInEmail.mockResolvedValue({
      data: null,
      error: { code: 'BANNED_USER', message: 'You have been banned from this application' },
    });
    const { container } = renderLogin();
    fillAndSubmit({ Email: 'a@b.com', Password: 'password123' }, 'Sign In');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.banned);
    expect(container.textContent).not.toContain('You have been banned');
  });

  it('shows neutral inline "Sign in failed" for other errors, never the Better Auth message', async () => {
    authMocks.signInEmail.mockResolvedValue({
      data: null,
      error: { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' },
    });
    const { container } = renderLogin();
    fillAndSubmit({ Email: 'a@b.com', Password: 'password123' }, 'Sign In');

    expect(await screen.findByText('Sign in failed')).toBeInTheDocument();
    // WR-C02: the neutral failure is announced as the only alert, with no branded copy.
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent(/^Sign in failed$/);
    expect(screen.queryByRole('button', { name: /Resend/ })).not.toBeInTheDocument();
    expect(container.textContent).not.toContain('Invalid email or password');
  });

  it('shows the rate-limit alert on a 429 email sign-in, not "Sign in failed" or the raw message', async () => {
    authMocks.signInEmail.mockResolvedValue(RATE_LIMITED);
    const { container } = renderLogin();
    fillAndSubmit({ Email: 'a@b.com', Password: 'password123' }, 'Sign In');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
    expect(screen.queryByText('Sign in failed')).not.toBeInTheDocument();
    expect(container.textContent).not.toContain('TOO_MANY_REQUESTS');
  });

  it('shows the rate-limit alert on a 429 Google sign-in', async () => {
    authMocks.social.mockResolvedValue(RATE_LIMITED);
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
  });

  it('clears the rate-limit alert on the next submit', async () => {
    authMocks.signInEmail.mockResolvedValueOnce(RATE_LIMITED);
    renderLogin();
    fillAndSubmit({ Email: 'a@b.com', Password: 'password123' }, 'Sign In');
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);

    fillAndSubmit({ Email: 'a@b.com', Password: 'password123' }, 'Sign In');
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/dashboard'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('clears the URL alert when the user submits again', async () => {
    renderLogin('error=INVITE_REQUIRED');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fillAndSubmit({ Email: 'a@b.com', Password: 'password123' }, 'Sign In');

    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/dashboard'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

// ---- /signup (server page) --------------------------------------------------

describe('SignupPage', () => {
  it('renders the generic refusal, a Sign in link, and no form without a token', async () => {
    classifyInvite.mockResolvedValue({ kind: 'none' });
    await renderSignup({});

    expect(classifyInvite).toHaveBeenCalledWith(undefined);
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.inviteOnly);
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Create Account' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Continue with Google/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Join the Family' })).toBeInTheDocument();
  });

  it('renders the used copy and hides the form for a used token', async () => {
    classifyInvite.mockResolvedValue({ kind: 'used' });
    await renderSignup({ token: 'tok' });

    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.inviteUsed);
    expect(screen.queryByRole('button', { name: 'Create Account' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Continue with Google/)).not.toBeInTheDocument();
  });

  it('renders the expired copy and hides the form for an expired token', async () => {
    classifyInvite.mockResolvedValue({ kind: 'expired' });
    await renderSignup({ token: 'tok' });

    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.inviteExpired);
    expect(screen.queryByRole('button', { name: 'Create Account' })).not.toBeInTheDocument();
  });

  it('renders the form with the invite email read-only for a valid token', async () => {
    classifyInvite.mockResolvedValue({
      kind: 'valid',
      email: 'family@example.com',
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    await renderSignup({ token: 'tok' });

    expect(classifyInvite).toHaveBeenCalledWith('tok');
    const email = screen.getByPlaceholderText('Email') as HTMLInputElement;
    expect(email.value).toBe('family@example.com');
    expect(email.readOnly).toBe(true);
    expect(email.className).toContain('bg-muted');
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/ })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('maps ?error= for a valid token into the form alert (wrong email)', async () => {
    classifyInvite.mockResolvedValue({
      kind: 'valid',
      email: 'family@example.com',
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    await renderSignup({ token: 'tok', error: 'INVITE_EMAIL_MISMATCH' });

    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.wrongEmail);
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
  });

  it.each(['access_denied', 'state_mismatch', 'invalid_code', 'unable_to_get_user_info'])(
    'shows a neutral "Sign up failed" (not the invite-only refusal) for ?error=%s on a valid token',
    async (code) => {
      classifyInvite.mockResolvedValue({
        kind: 'valid',
        email: 'family@example.com',
        expiresAt: new Date(Date.now() + 86_400_000),
      });
      const { container } = await renderSignup({ token: 'tok', error: code });

      // WR-C02: the neutral failure is announced as the only alert.
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(screen.getByRole('alert')).toHaveTextContent(/^Sign up failed$/);
      expect(container.textContent).not.toContain(AUTH_COPY.inviteOnly);
      expect(container.textContent).not.toContain(code);
      expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Continue with Google/ })).toBeInTheDocument();
    },
  );
});

// ---- SignupForm (client) ----------------------------------------------------

describe('SignupForm', () => {
  const props = { token: 'tok/+=', email: 'family@example.com', initialErrorCode: null };

  it('missing name and short password: inline themed errors, no invite claim or sign-up', () => {
    render(<SignupForm {...props} />);
    const form = screen.getByRole('button', { name: 'Create Account' }).closest('form');
    expect(form).toHaveAttribute('novalidate');
    fillAndSubmit({ Password: 'short' }, 'Create Account');
    expect(screen.getByText(AUTH_COPY.nameRequired)).toBeInTheDocument();
    expect(screen.getByText(AUTH_COPY.passwordTooShort)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Full name')).toHaveFocus();
    expect(startInviteSignup).not.toHaveBeenCalled();
    expect(authMocks.signUpEmail).not.toHaveBeenCalled();
  });

  it('keeps the form visible alongside an initial wrong-email alert', () => {
    render(<SignupForm {...props} initialErrorCode="INVITE_EMAIL_MISMATCH" />);
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_COPY.wrongEmail);
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/ })).toBeInTheDocument();
  });

  it('Google: sets the invite cookie first, then signs in with errorCallbackURL back to /signup', async () => {
    render(<SignupForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));

    await waitFor(() => expect(authMocks.social).toHaveBeenCalled());
    expect(startInviteSignup).toHaveBeenCalledWith('tok/+=');
    expect(startInviteSignup.mock.invocationCallOrder[0]).toBeLessThan(
      authMocks.social.mock.invocationCallOrder[0],
    );
    expect(authMocks.social).toHaveBeenCalledWith({
      provider: 'google',
      callbackURL: '/dashboard',
      errorCallbackURL: `${window.location.origin}/signup?token=${encodeURIComponent('tok/+=')}`,
    });
  });

  it('Google: shows the mapped alert and does not redirect when the invite is refused', async () => {
    startInviteSignup.mockResolvedValue({ ok: false, code: 'INVITE_USED' });
    render(<SignupForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.inviteUsed);
    expect(authMocks.social).not.toHaveBeenCalled();
    expectRefusalView();
  });

  it('email: sets the invite cookie, then signs up with name, invite email, and password', async () => {
    render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

    await waitFor(() =>
      expect(nav.push).toHaveBeenCalledWith('/verify?email=' + encodeURIComponent('family@example.com')),
    );
    expect(nav.push).not.toHaveBeenCalledWith('/dashboard');
    expect(startInviteSignup).toHaveBeenCalledWith('tok/+=');
    expect(startInviteSignup.mock.invocationCallOrder[0]).toBeLessThan(
      authMocks.signUpEmail.mock.invocationCallOrder[0],
    );
    expect(authMocks.signUpEmail).toHaveBeenCalledWith({
      name: 'Jane Hudson',
      email: 'family@example.com',
      password: 'password123',
    });
  });

  it('email: a network failure shows the connection alert and re-enables the button', async () => {
    authMocks.signUpEmail.mockRejectedValue(new TypeError('Failed to fetch'));
    render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.requestFailed);
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeEnabled();
  });

  it('email: a rejected invite-cookie action shows the connection alert, never signs up', async () => {
    startInviteSignup.mockRejectedValue(new Error('network'));
    render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.requestFailed);
    expect(authMocks.signUpEmail).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeEnabled();
  });

  it('Google: a rejected invite-cookie action shows the connection alert and re-enables Google', async () => {
    startInviteSignup.mockRejectedValue(new Error('network'));
    render(<SignupForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.requestFailed);
    expect(screen.getByRole('button', { name: /Continue with Google/ })).toBeEnabled();
  });

  it('email: a password over 128 characters gets the inline too-long error, no request', () => {
    render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'x'.repeat(129) }, 'Create Account');
    expect(screen.getByText(AUTH_COPY.passwordTooLong)).toBeInTheDocument();
    expect(startInviteSignup).not.toHaveBeenCalled();
  });

  it('email: server PASSWORD_TOO_LONG maps to the inline field error, not "Sign up failed"', async () => {
    authMocks.signUpEmail.mockResolvedValue({
      data: null,
      error: { code: 'PASSWORD_TOO_LONG', message: 'RAW' },
    });
    render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

    expect(await screen.findByText(AUTH_COPY.passwordTooLong)).toBeInTheDocument();
    expect(screen.queryByText('Sign up failed')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Password')).toHaveAttribute('aria-invalid', 'true');
  });

  it('email: refused invite shows the alert and never calls signUp.email', async () => {
    startInviteSignup.mockResolvedValue({ ok: false, code: 'INVITE_EXPIRED' });
    render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.inviteExpired);
    expect(authMocks.signUpEmail).not.toHaveBeenCalled();
    expectRefusalView();
  });

  it.each([
    ['INVITE_USED', AUTH_COPY.inviteUsed],
    ['INVITE_EXPIRED', AUTH_COPY.inviteExpired],
    ['INVITE_REQUIRED', AUTH_COPY.inviteOnly],
  ])(
    'email: auth hook refusal %s after load swaps the form for the refusal view',
    async (code, copy) => {
      authMocks.signUpEmail.mockResolvedValue({ data: null, error: { code, message: code } });
      render(<SignupForm {...props} />);
      fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

      expect(await screen.findByRole('alert')).toHaveTextContent(copy);
      expectRefusalView();
      expect(nav.push).not.toHaveBeenCalled();
    },
  );

  it('startInviteSignup INVITE_REQUIRED (invite revoked) shows the generic refusal view', async () => {
    startInviteSignup.mockResolvedValue({ ok: false, code: 'INVITE_REQUIRED' });
    render(<SignupForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.inviteOnly);
    expectRefusalView();
  });

  it('email: INVITE_EMAIL_MISMATCH shows the wrong-email alert and keeps the form', async () => {
    authMocks.signUpEmail.mockResolvedValue({
      data: null,
      error: { code: 'INVITE_EMAIL_MISMATCH', message: 'INVITE_EMAIL_MISMATCH' },
    });
    render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.wrongEmail);
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('email: a 429 shows the rate-limit alert, not "Sign up failed"', async () => {
    authMocks.signUpEmail.mockResolvedValue(RATE_LIMITED);
    render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
    expect(screen.queryByText('Sign up failed')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
  });

  it('Google: a 429 shows the rate-limit alert, not "Sign up failed"', async () => {
    authMocks.social.mockResolvedValue(RATE_LIMITED);
    render(<SignupForm {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_COPY.rateLimited);
    expect(screen.queryByText('Sign up failed')).not.toBeInTheDocument();
  });

  it('email: unknown error codes show inline "Sign up failed", never the Better Auth message', async () => {
    authMocks.signUpEmail.mockResolvedValue({
      data: null,
      error: {
        code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
        message: 'User already exists. Use another email.',
      },
    });
    const { container } = render(<SignupForm {...props} />);
    fillAndSubmit({ 'Full name': 'Jane Hudson', Password: 'password123' }, 'Create Account');

    expect(await screen.findByText('Sign up failed')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent(/^Sign up failed$/);
    expect(container.textContent).not.toContain('already exists');
  });
});
