import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { createContext, useContext, type ReactNode } from 'react';

// ---- mocks (hoisted) --------------------------------------------------------

const actions = vi.hoisted(() => ({
  updateUserRole: vi.fn(),
  banUser: vi.fn(),
  unbanUser: vi.fn(),
  createInvite: vi.fn(),
}));

vi.mock('@/lib/dashboard-actions', () => actions);

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

// Radix Select portals/pointer logic is not exercisable in happy-dom; a minimal
// stand-in keeps the rendered options and onValueChange wiring observable.
vi.mock('@/components/ui/select', () => {
  const Ctx = createContext<(v: string) => void>(() => {});
  return {
    Select: ({ children, onValueChange }: { children: ReactNode; onValueChange: (v: string) => void }) => (
      <Ctx.Provider value={onValueChange}>{children}</Ctx.Provider>
    ),
    SelectTrigger: ({ children, 'aria-label': label }: { children: ReactNode; 'aria-label'?: string }) => (
      <div role="combobox" aria-controls="roles" aria-expanded={false} aria-label={label}>
        {children}
      </div>
    ),
    SelectValue: () => null,
    SelectContent: ({ children }: { children: ReactNode }) => <div role="listbox">{children}</div>,
    SelectItem: function SelectItem({ value, children }: { value: string; children: ReactNode }) {
      const onValueChange = useContext(Ctx);
      return (
        <div role="option" aria-selected={false} data-value={value} onClick={() => onValueChange(value)}>
          {children}
        </div>
      );
    },
  };
});

import { MemberActions } from '@/app/(dashboard)/dashboard/members/member-actions';
import { InviteForm } from '@/app/(dashboard)/dashboard/members/invite-form';
import { ACTION_FALLBACK_MESSAGE } from '@/lib/action-result';
import { TEXT_LIMITS } from '@/lib/schemas';

function renderMember(props: Partial<React.ComponentProps<typeof MemberActions>> = {}) {
  return render(
    <MemberActions
      userId="target-1"
      userName="Jane Hudson"
      currentRole="member"
      isBanned={false}
      isSelf={false}
      {...props}
    />
  );
}

async function confirmBan() {
  fireEvent.click(screen.getByRole('button', { name: 'Ban Jane Hudson' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ban User' }));
}

describe('MemberActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders nothing for the owner row', () => {
    const { container } = renderMember({ currentRole: 'owner' });
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for the acting user's own row", () => {
    const { container } = renderMember({ currentRole: 'admin', isSelf: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('offers only member and admin roles plus a Ban trigger for another member', () => {
    renderMember();
    const values = screen.getAllByRole('option').map((o) => o.getAttribute('data-value'));
    expect(values).toEqual(['member', 'admin']);
    expect(screen.getByRole('button', { name: 'Ban Jane Hudson' })).toBeInTheDocument();
  });

  it('names the role select and Ban/Unban after the member (WR-C05)', () => {
    renderMember();
    expect(screen.getByRole('combobox', { name: 'Role for Jane Hudson' })).toBeInTheDocument();
    const ban = screen.getByRole('button', { name: 'Ban Jane Hudson' });
    expect(ban).toHaveTextContent('Ban');
    cleanup();
    renderMember({ isBanned: true, userName: 'kid@example.com' });
    expect(screen.getByRole('combobox', { name: 'Role for kid@example.com' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unban kid@example.com' })).toHaveTextContent('Unban');
  });

  it('tells the owner the user will be signed out immediately', async () => {
    renderMember();
    fireEvent.click(screen.getByRole('button', { name: 'Ban Jane Hudson' }));
    expect(await screen.findByText(/They will be signed out immediately\./)).toBeInTheDocument();
  });

  it('maps a returned OWNER_ACCOUNT_LOCKED code to UI-SPEC copy inside the open dialog', async () => {
    actions.banUser.mockResolvedValue({ ok: false, error: 'OWNER_ACCOUNT_LOCKED' });
    renderMember();
    await confirmBan();

    expect(await screen.findByRole('alert')).toHaveTextContent("The owner account can't be changed.");
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('shows the fixed fallback, never the thrown message, when banUser rejects', async () => {
    actions.banUser.mockRejectedValue(new Error('secret internal detail'));
    renderMember();
    await confirmBan();

    expect(await screen.findByRole('alert')).toHaveTextContent(ACTION_FALLBACK_MESSAGE);
    expect(document.body.textContent).not.toContain('secret internal detail');
  });

  it('toasts success when a role change succeeds', async () => {
    actions.updateUserRole.mockResolvedValue({ ok: true });
    renderMember();
    fireEvent.click(screen.getByRole('option', { name: 'admin' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Role updated to admin'));
    expect(actions.updateUserRole).toHaveBeenCalledWith('target-1', 'admin');
  });

  it('maps a returned SELF_ACCOUNT_LOCKED code on role change', async () => {
    actions.updateUserRole.mockResolvedValue({ ok: false, error: 'SELF_ACCOUNT_LOCKED' });
    renderMember();
    fireEvent.click(screen.getByRole('option', { name: 'admin' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("You can't change your own account.")
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('uses the unban fallback for an unknown code', async () => {
    actions.unbanUser.mockResolvedValue({ ok: false, error: 'SOMETHING_ELSE' });
    renderMember({ isBanned: true });
    fireEvent.click(screen.getByRole('button', { name: 'Unban Jane Hudson' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(ACTION_FALLBACK_MESSAGE));
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe('MemberActions ban reason', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('caps the reason at the server limit (WR-C06)', async () => {
    renderMember();
    fireEvent.click(screen.getByRole('button', { name: 'Ban Jane Hudson' }));
    const input = await screen.findByLabelText('Reason (optional)');
    expect(input).toHaveAttribute('maxlength', String(TEXT_LIMITS.banReason));
  });

  it('keeps the dialog open with "Banning..." until the server answers, then closes (WR-C06)', async () => {
    let resolve!: (v: { ok: true }) => void;
    actions.banUser.mockReturnValue(new Promise((r) => (resolve = r)));
    renderMember();
    fireEvent.click(screen.getByRole('button', { name: 'Ban Jane Hudson' }));
    fireEvent.change(await screen.findByLabelText('Reason (optional)'), { target: { value: 'spam' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ban User' }));

    const pending = await screen.findByRole('button', { name: 'Banning...' });
    expect(pending).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(actions.banUser).toHaveBeenCalledWith('target-1', 'spam');

    resolve({ ok: true });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(toast.success).toHaveBeenCalledWith('User banned');
  });

  it('labels the ban reason input', async () => {
    renderMember();
    fireEvent.click(screen.getByRole('button', { name: 'Ban Jane Hudson' }));
    const input = await screen.findByLabelText('Reason (optional)');
    expect(input).toHaveAttribute('id', 'ban-reason');
    expect(input).toHaveAttribute('placeholder', 'Why is this user being banned?');
  });
});

describe('InviteForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  function typeEmail(value: string) {
    fireEvent.change(screen.getByLabelText('Email'), { target: { value } });
  }

  it('keeps the visible Email label tied to the input and the help text', () => {
    render(<InviteForm />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('id', 'invite-email');
    expect(input.getAttribute('aria-describedby')).toContain('invite-email-help');
    const label = document.querySelector('label[for="invite-email"]');
    expect(label).toHaveClass('text-sm', 'font-medium');
  });

  it('renders a required Email field, member helper, no role choice, and a disabled submit', () => {
    render(<InviteForm />);

    const input = screen.getByLabelText('Email');
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('type', 'email');
    expect(screen.queryByText(/\(optional\)/)).not.toBeInTheDocument();
    expect(screen.getByText("They'll join as a member.")).toBeInTheDocument();
    expect(screen.queryByText('Role')).not.toBeInTheDocument();
    expect(screen.queryByRole('option')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Invite' })).toBeDisabled();
  });

  it('keeps the submit disabled for an invalid email', () => {
    render(<InviteForm />);
    typeEmail('not-an-email');
    expect(screen.getByRole('button', { name: 'Create Invite' })).toBeDisabled();
  });

  it('shows the invite email copy when the server returns INVITE_EMAIL_INVALID', async () => {
    actions.createInvite.mockResolvedValue({ ok: false, error: 'INVITE_EMAIL_INVALID' });
    render(<InviteForm />);
    typeEmail('kid@example.com');

    const button = screen.getByRole('button', { name: 'Create Invite' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Enter the email address this invite is for.')
    );
    expect(screen.queryByText(/\/signup\?token=/)).not.toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();

    const sent = actions.createInvite.mock.calls[0][0] as FormData;
    expect(sent.get('email')).toBe('kid@example.com');
    expect(sent.has('role')).toBe(false);
  });

  it('says the invite was sent and shows the server link (D-29/D-31)', async () => {
    actions.createInvite.mockResolvedValue({
      ok: true,
      token: 'abc',
      inviteUrl: 'https://thehudsonfam.com/signup?token=abc',
      emailed: true,
    });
    render(<InviteForm />);
    typeEmail('kid@example.com');

    const button = screen.getByRole('button', { name: 'Create Invite' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Invite sent to kid@example.com.'),
    );
    const link = screen.getByText('https://thehudsonfam.com/signup?token=abc');
    // WR-C04: the fallback link is readable text, not accent (2.08:1 on linen).
    expect(link).toHaveClass('text-foreground', 'font-mono');
    expect(link).not.toHaveClass('text-accent');
  });

  it('the sent notice uses foreground text with a success icon for AA contrast (WR-C03)', async () => {
    actions.createInvite.mockResolvedValue({ ok: true, token: 'abc', inviteUrl: null, emailed: true });
    render(<InviteForm />);
    typeEmail('kid@example.com');
    const button = screen.getByRole('button', { name: 'Create Invite' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    const notice = (await screen.findByText('Invite sent to kid@example.com.')).parentElement!;
    expect(notice).toHaveClass('bg-success/10', 'border-success/25', 'text-foreground');
    expect(notice).not.toHaveClass('text-success');
    const icon = notice.querySelector('svg');
    expect(icon).toHaveClass('text-success');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });

  it('announces through a status region that exists before the result (WR-C08)', async () => {
    actions.createInvite.mockResolvedValue({ ok: true, token: 'abc', inviteUrl: null, emailed: true });
    render(<InviteForm />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
    typeEmail('kid@example.com');
    const button = screen.getByRole('button', { name: 'Create Invite' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(region).toHaveTextContent('Invite sent to kid@example.com.'));
    expect(screen.getByRole('status')).toBe(region);
  });

  it('shows the address lower-cased, as stored and emailed', async () => {
    actions.createInvite.mockResolvedValue({ ok: true, token: 'abc', inviteUrl: null, emailed: true });
    render(<InviteForm />);
    typeEmail('Kid@Example.com');
    const button = screen.getByRole('button', { name: 'Create Invite' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Invite sent to kid@example.com.'),
    );
  });

  it('a refused clipboard says so instead of failing silently (D-31 fallback)', async () => {
    actions.createInvite.mockResolvedValue({ ok: true, token: 'abc', inviteUrl: null, emailed: false });
    const writeText = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<InviteForm />);
    typeEmail('kid@example.com');
    const button = screen.getByRole('button', { name: 'Create Invite' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole('button', { name: /copy/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't copy. Select the link and copy it manually."),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('says the email did not send and still shows the link to copy (D-31)', async () => {
    actions.createInvite.mockResolvedValue({ ok: true, token: 'abc', inviteUrl: null, emailed: false });
    render(<InviteForm />);
    typeEmail('kid@example.com');

    const button = screen.getByRole('button', { name: 'Create Invite' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        "Invite created, but the email didn't send. Copy the link below and share it.",
      ),
    );
    expect(screen.getByText(/\/signup\?token=abc/)).toBeInTheDocument();
  });

  it('shows the fixed fallback when createInvite rejects', async () => {
    actions.createInvite.mockRejectedValue(new Error('boom'));
    render(<InviteForm />);
    typeEmail('kid@example.com');

    const button = screen.getByRole('button', { name: 'Create Invite' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(ACTION_FALLBACK_MESSAGE));
    expect(screen.queryByText(/\/signup\?token=/)).not.toBeInTheDocument();
  });
});
