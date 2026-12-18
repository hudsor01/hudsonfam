import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock next/cache and next/navigation
const mockRevalidatePath = vi.fn();
const mockUpdateTag = vi.fn();
const mockRevalidateTag = vi.fn();
const mockRedirect = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}));

vi.mock('next/navigation', () => ({
  redirect: (...args: unknown[]) => mockRedirect(...args),
}));

const mockDeleteImageFiles = vi.fn();

vi.mock('@/lib/images', () => ({
  deleteImageFiles: (...args: unknown[]) => mockDeleteImageFiles(...args),
}));

// Mock session/auth
const mockRequireRole = vi.fn();

vi.mock('@/lib/session', () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
}));

// Mock the invite email (D-29): no Resend calls from action tests.
const mockInviteSignupUrl = vi.fn((token: string): string | null => `https://thehudsonfam.com/signup?token=${token}`);
const mockSendInviteEmail = vi.fn<(to: string, url: string, token: string) => Promise<boolean>>(
  async () => true,
);

vi.mock('@/lib/email', () => ({
  inviteSignupUrl: (token: string) => mockInviteSignupUrl(token),
  sendInviteEmail: (to: string, url: string, token: string) => mockSendInviteEmail(to, url, token),
}));

// Mock prisma
import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

// Import the actions under test
import {
  updateUserRole,
  banUser,
  unbanUser,
  deletePhoto,
  createInvite,
  deleteInvite,
} from '@/lib/dashboard-actions';

const fakeSession = {
  user: { id: 'user-1', name: 'Test User', email: 'test@test.com', role: 'owner' },
  session: { id: 'session-1', token: 'token' },
};

const INVALID_INPUT = { ok: false, error: 'INVALID_INPUT' };
const prismaErr = (code: string) => Object.assign(new Error(code), { code });

function makeFormData(data: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(data)) {
    fd.append(key, value);
  }
  return fd;
}

describe('dashboard-actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireRole.mockResolvedValue(fakeSession);
    prismaMock.user.update.mockResolvedValue({ id: 'target-1' });
    prismaMock.user.findUnique.mockResolvedValue({ id: 'target-1', role: 'member' });
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.$transaction.mockImplementation(async (arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: typeof prismaMock) => unknown)(prismaMock)
    );
    prismaMock.photo.updateMany.mockResolvedValue({ count: 1 });
    mockDeleteImageFiles.mockResolvedValue(undefined);
    prismaMock.inviteToken.create.mockResolvedValue({ id: 'invite-1', token: 'abc-123' });
    prismaMock.inviteToken.delete.mockResolvedValue({ id: 'invite-1' });
  });

  // --------------- Members ---------------

  // Write mocks that must stay untouched when a member action refuses.
  function expectNoMemberWrite() {
    expect(prismaMock.user.update).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
  }

  describe('updateUserRole', () => {
    it.each(['admin', 'member'])(
      'requires owner, sets role %s and revokes sessions in one transaction',
      async (role) => {
        expect(await updateUserRole('target-1', role)).toEqual({ ok: true });

        expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
        expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
        expect(prismaMock.user.update).toHaveBeenCalledWith({
          where: { id: 'target-1' },
          data: { role },
        });
        expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({
          where: { userId: 'target-1' },
        });
        const ops = prismaMock.$transaction.mock.calls[0][0];
        expect(Array.isArray(ops)).toBe(true);
        expect(ops).toHaveLength(2);
        expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/members');
      }
    );

    it.each(['owner', '', 'superuser'])(
      'returns INVALID_INPUT for role "%s" with no write',
      async (role) => {
        expect(await updateUserRole('target-1', role)).toEqual({
          ok: false,
          error: 'INVALID_INPUT',
        });
        expectNoMemberWrite();
        expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
      }
    );

    it('returns OWNER_ACCOUNT_LOCKED for the owner account', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'target-1', role: 'owner' });

      expect(await updateUserRole('target-1', 'member')).toEqual({
        ok: false,
        error: 'OWNER_ACCOUNT_LOCKED',
      });
      expectNoMemberWrite();
    });

    it('returns SELF_ACCOUNT_LOCKED for the acting user', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1', role: 'admin' });

      expect(await updateUserRole('user-1', 'member')).toEqual({
        ok: false,
        error: 'SELF_ACCOUNT_LOCKED',
      });
      expectNoMemberWrite();
    });

    it('returns NOT_FOUND for an unknown user', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      expect(await updateUserRole('ghost', 'admin')).toEqual({
        ok: false,
        error: 'NOT_FOUND',
      });
      expectNoMemberWrite();
    });
  });

  describe('banUser', () => {
    it('bans user with reason and revokes sessions in one transaction', async () => {
      expect(await banUser('target-1', 'spam')).toEqual({ ok: true });

      expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
      expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'target-1' },
        data: { banned: true, banReason: 'spam' },
      });
      expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'target-1' },
      });
      expect(prismaMock.$transaction.mock.calls[0][0]).toHaveLength(2);
    });

    it('handles empty reason', async () => {
      expect(await banUser('target-1', '')).toEqual({ ok: true });

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'target-1' },
        data: { banned: true, banReason: null },
      });
    });

    it('returns OWNER_ACCOUNT_LOCKED for the owner account', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'target-1', role: 'owner' });

      expect(await banUser('target-1', 'spam')).toEqual({
        ok: false,
        error: 'OWNER_ACCOUNT_LOCKED',
      });
      expectNoMemberWrite();
    });

    it('returns SELF_ACCOUNT_LOCKED for the acting user', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1', role: 'member' });

      expect(await banUser('user-1', 'spam')).toEqual({
        ok: false,
        error: 'SELF_ACCOUNT_LOCKED',
      });
      expectNoMemberWrite();
    });

    it('returns NOT_FOUND for an unknown user', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      expect(await banUser('ghost', 'spam')).toEqual({ ok: false, error: 'NOT_FOUND' });
      expectNoMemberWrite();
    });
  });

  describe('unbanUser', () => {
    it('clears ban fields', async () => {
      expect(await unbanUser('target-1')).toEqual({ ok: true });

      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'target-1' },
        data: { banned: false, banReason: null, banExpires: null },
      });
    });

    it('returns OWNER_ACCOUNT_LOCKED for the owner account', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'target-1', role: 'owner' });

      expect(await unbanUser('target-1')).toEqual({
        ok: false,
        error: 'OWNER_ACCOUNT_LOCKED',
      });
      expectNoMemberWrite();
    });

    it('returns SELF_ACCOUNT_LOCKED for the acting user', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'user-1', role: 'member' });

      expect(await unbanUser('user-1')).toEqual({
        ok: false,
        error: 'SELF_ACCOUNT_LOCKED',
      });
      expectNoMemberWrite();
    });
  });

  describe('deletePhoto (DATA-06: Move to Trash)', () => {
    it.each(['owner', 'admin'])('as %s marks the photo deleted by the session user and returns ok', async (role) => {
      mockRequireRole.mockResolvedValue({ ...fakeSession, user: { ...fakeSession.user, id: `${role}-1`, role } });

      expect(await deletePhoto('photo-1')).toEqual({ ok: true });

      expect(mockRequireRole).toHaveBeenCalledWith(['owner', 'admin']);
      expect(prismaMock.photo.updateMany).toHaveBeenCalledTimes(1);
      expect(prismaMock.photo.updateMany).toHaveBeenCalledWith({
        where: { id: 'photo-1', deletedAt: null },
        data: { deletedAt: expect.any(Date), deletedById: `${role}-1` },
      });
    });

    it('keeps the row, its memberships and its R2 objects (no hard delete, no R2 call)', async () => {
      expect(await deletePhoto('photo-1')).toEqual({ ok: true });

      expect(prismaMock.photo.delete).not.toHaveBeenCalled();
      expect(prismaMock.photo.deleteMany).not.toHaveBeenCalled();
      expect(prismaMock.collectionPhoto.deleteMany).not.toHaveBeenCalled();
      expect(prismaMock.collectionPhoto.delete).not.toHaveBeenCalled();
      expect(mockDeleteImageFiles).not.toHaveBeenCalled();
    });

    it('revalidates the dashboard list, the Trash and the public photos page', async () => {
      expect(await deletePhoto('photo-1')).toEqual({ ok: true });

      expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos');
      expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/photos/trash');
      expect(mockRevalidatePath).toHaveBeenCalledWith('/photos');
      expect(mockRevalidatePath).toHaveBeenCalledTimes(3);
    });

    it('expires the cached public photo readers with updateTag (DATA-08)', async () => {
      expect(await deletePhoto('photo-1')).toEqual({ ok: true });

      expect(mockUpdateTag).toHaveBeenCalledTimes(1);
      expect(mockUpdateTag).toHaveBeenCalledWith('public-photos');
      expect(mockRevalidateTag).not.toHaveBeenCalled();
      // The tag is expired only after the soft delete is written.
      expect(prismaMock.photo.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        mockUpdateTag.mock.invocationCallOrder[0]
      );
    });

    it('does not touch the cache on INVALID_INPUT', async () => {
      expect(await deletePhoto('')).toEqual({ ok: false, error: 'INVALID_INPUT' });

      expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
      expect(mockUpdateTag).not.toHaveBeenCalled();
    });

    it('returns NOT_FOUND when the photo is missing or already in the Trash (count 0)', async () => {
      prismaMock.photo.updateMany.mockResolvedValue({ count: 0 });

      expect(await deletePhoto('photo-1')).toEqual({ ok: false, error: 'NOT_FOUND' });

      expect(mockDeleteImageFiles).not.toHaveBeenCalled();
      expect(mockRevalidatePath).not.toHaveBeenCalled();
      expect(mockUpdateTag).not.toHaveBeenCalled();
    });

    it('propagates an unexpected DB failure', async () => {
      prismaMock.photo.updateMany.mockRejectedValue(new Error('db down'));

      await expect(deletePhoto('photo-1')).rejects.toThrow('db down');
      expect(mockDeleteImageFiles).not.toHaveBeenCalled();
      expect(mockRevalidatePath).not.toHaveBeenCalled();
    });

    it('does nothing when requireRole refuses (members cannot delete)', async () => {
      mockRequireRole.mockRejectedValue(new Error('Forbidden'));

      await expect(deletePhoto('photo-1')).rejects.toThrow('Forbidden');
      expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
    });
  });

  // --------------- Invites ---------------

  describe('createInvite', () => {
    it('emails the invite link to the invited address (D-29)', async () => {
      const result = await createInvite(makeFormData({ email: ' Kid@Example.COM ' }));
      const { token } = prismaMock.inviteToken.create.mock.calls[0][0].data as { token: string };

      expect(mockSendInviteEmail).toHaveBeenCalledWith(
        'kid@example.com',
        `https://thehudsonfam.com/signup?token=${token}`,
        token,
      );
      expect(result).toMatchObject({ ok: true, emailed: true });
    });

    it('keeps the invite and reports emailed: false when the send fails (D-31)', async () => {
      mockSendInviteEmail.mockResolvedValueOnce(false);
      const result = await createInvite(makeFormData({ email: 'friend@example.com' }));

      expect(prismaMock.inviteToken.create).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({ ok: true, emailed: false });
    });

    it('skips the email when no origin is known and returns a null link', async () => {
      mockInviteSignupUrl.mockReturnValueOnce(null);
      const result = await createInvite(makeFormData({ email: 'friend@example.com' }));

      expect(mockSendInviteEmail).not.toHaveBeenCalled();
      expect(result).toMatchObject({ ok: true, inviteUrl: null, emailed: false });
    });

    it('creates a member invite with 7-day expiry', async () => {
      const result = await createInvite(makeFormData({ email: 'friend@example.com' }));

      expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
      expect(prismaMock.inviteToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: 'friend@example.com',
          role: 'member',
          createdBy: 'user-1',
        }),
      });

      const callArgs = prismaMock.inviteToken.create.mock.calls[0][0].data;
      expect(typeof callArgs.token).toBe('string');
      expect(result).toEqual({
        ok: true,
        token: callArgs.token,
        inviteUrl: `https://thehudsonfam.com/signup?token=${callArgs.token}`,
        emailed: true,
      });

      // Expiry should be ~7 days from now
      const expiresAt = callArgs.expiresAt as Date;
      const daysDiff = (expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      expect(daysDiff).toBeGreaterThan(6.9);
      expect(daysDiff).toBeLessThan(7.1);
    });

    it('trims and lower-cases the email', async () => {
      await createInvite(makeFormData({ email: ' Kid@Example.COM ' }));

      const callArgs = prismaMock.inviteToken.create.mock.calls[0][0].data;
      expect(callArgs.email).toBe('kid@example.com');
    });

    it('ignores a submitted role and always stores member', async () => {
      await createInvite(makeFormData({ email: 'friend@example.com', role: 'admin' }));

      const callArgs = prismaMock.inviteToken.create.mock.calls[0][0].data;
      expect(callArgs.role).toBe('member');
    });

    it('returns the generated token', async () => {
      const result = await createInvite(makeFormData({ email: 'friend@example.com' }));

      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error('expected ok');
      expect(typeof result.token).toBe('string');
      expect(result.token.length).toBeGreaterThan(0);
    });

    it('returns INVITE_EMAIL_INVALID when the email is missing', async () => {
      expect(await createInvite(makeFormData({}))).toEqual({
        ok: false,
        error: 'INVITE_EMAIL_INVALID',
      });
      expect(prismaMock.inviteToken.create).not.toHaveBeenCalled();
    });

    it.each(['', '   ', 'not-an-email'])(
      'returns INVITE_EMAIL_INVALID for email "%s"',
      async (email) => {
        expect(await createInvite(makeFormData({ email }))).toEqual({
          ok: false,
          error: 'INVITE_EMAIL_INVALID',
        });
        expect(prismaMock.inviteToken.create).not.toHaveBeenCalled();
      }
    );
  });

  describe('deleteInvite', () => {
    it('deletes invite (owner only) and returns ok', async () => {
      expect(await deleteInvite('invite-1')).toEqual({ ok: true });

      expect(mockRequireRole).toHaveBeenCalledWith(['owner']);
      expect(prismaMock.inviteToken.delete).toHaveBeenCalledWith({ where: { id: 'invite-1' } });
      expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/members');
    });

    it('returns NOT_FOUND on P2025', async () => {
      prismaMock.inviteToken.delete.mockRejectedValue(prismaErr('P2025'));
      expect(await deleteInvite('gone')).toEqual({ ok: false, error: 'NOT_FOUND' });
    });
  });

  // --------------- AUTHZ-07 validation and typed errors ---------------

  describe('AUTHZ-07 id validation', () => {
    const badIds: unknown[] = [123, '', 'x'.repeat(65), null, undefined, {}];

    it.each(badIds)('rejects id %j with INVALID_INPUT and no prisma call', async (bad) => {
      const id = bad as string;
      expect(await updateUserRole(id, 'member')).toEqual(INVALID_INPUT);
      expect(await banUser(id, 'x')).toEqual(INVALID_INPUT);
      expect(await unbanUser(id)).toEqual(INVALID_INPUT);
      expect(await deletePhoto(id)).toEqual(INVALID_INPUT);
      expect(await deleteInvite(id)).toEqual(INVALID_INPUT);
      expect(mockRequireRole).toHaveBeenCalled();
      expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.photo.findUnique).not.toHaveBeenCalled();
      expect(prismaMock.photo.updateMany).not.toHaveBeenCalled();
      expect(prismaMock.inviteToken.delete).not.toHaveBeenCalled();
      expectNoMemberWrite();
    });

    it('banUser rejects a non-string reason', async () => {
      expect(await banUser('target-1', 5 as unknown as string)).toEqual(INVALID_INPUT);
      expectNoMemberWrite();
    });
  });

  describe('AUTHZ-07 banUser reason', () => {
    it('501-char reason returns FIELD_TOO_LONG', async () => {
      expect(await banUser('target-1', 'r'.repeat(501))).toEqual({
        ok: false,
        error: 'FIELD_TOO_LONG',
      });
      expectNoMemberWrite();
    });

    it('trims the reason before storing', async () => {
      expect(await banUser('target-1', '  ok  ')).toEqual({ ok: true });
      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'target-1' },
        data: { banned: true, banReason: 'ok' },
      });
    });

    it('whitespace-only reason stores null', async () => {
      await banUser('target-1', '   ');
      expect(prismaMock.user.update).toHaveBeenCalledWith({
        where: { id: 'target-1' },
        data: { banned: true, banReason: null },
      });
    });
  });

  describe('AUTHZ-07 P2025 -> NOT_FOUND', () => {
    it('updateUserRole and banUser (transaction)', async () => {
      prismaMock.$transaction.mockRejectedValue(prismaErr('P2025'));
      expect(await updateUserRole('target-1', 'admin')).toEqual({ ok: false, error: 'NOT_FOUND' });
      expect(await banUser('target-1', 'x')).toEqual({ ok: false, error: 'NOT_FOUND' });
    });

    it('unbanUser (update)', async () => {
      prismaMock.user.update.mockRejectedValue(prismaErr('P2025'));
      expect(await unbanUser('target-1')).toEqual({ ok: false, error: 'NOT_FOUND' });
    });

    it('unmapped Prisma errors still throw', async () => {
      prismaMock.user.update.mockRejectedValue(prismaErr('P1001'));
      await expect(unbanUser('target-1')).rejects.toThrow('P1001');
    });
  });

  describe('AUTHZ-07 createInvite input shape', () => {
    it('a non-FormData argument returns INVALID_INPUT', async () => {
      expect(await createInvite({ email: 'a@b.co' } as unknown as FormData)).toEqual(INVALID_INPUT);
      expect(prismaMock.inviteToken.create).not.toHaveBeenCalled();
    });

    it('a File email returns INVITE_EMAIL_INVALID', async () => {
      const fd = new FormData();
      fd.append('email', new File(['x'], 'a.txt'));
      expect(await createInvite(fd)).toEqual({ ok: false, error: 'INVITE_EMAIL_INVALID' });
      expect(prismaMock.inviteToken.create).not.toHaveBeenCalled();
    });
  });

  // --------------- Auth checks ---------------

  describe('auth enforcement', () => {
    it('owner-only actions reject non-owners', async () => {
      mockRequireRole.mockRejectedValue(new Error('Forbidden'));

      await expect(updateUserRole('target-1', 'admin')).rejects.toThrow('Forbidden');
      await expect(banUser('target-1', 'spam')).rejects.toThrow('Forbidden');
      await expect(unbanUser('target-1')).rejects.toThrow('Forbidden');
      await expect(
        createInvite(makeFormData({ email: 'friend@example.com' }))
      ).rejects.toThrow('Forbidden');

      expect(prismaMock.user.update).not.toHaveBeenCalled();
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
      expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
      expect(prismaMock.inviteToken.create).not.toHaveBeenCalled();
    });
  });
});
