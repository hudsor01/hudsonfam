import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetSession = vi.fn();
const mockRedirect = vi.fn((url: string) => {
  throw new Error('NEXT_REDIRECT:' + url);
});

vi.mock('@/lib/auth', () => ({
  auth: { api: { getSession: (...args: unknown[]) => mockGetSession(...args) } },
}));

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
}));

vi.mock('next/navigation', () => ({
  redirect: (url: string) => mockRedirect(url),
}));

import '../mocks/prisma';
import { prismaMock } from '../mocks/prisma';

import { requireSession, requireRole, getActiveSession, isBannedSession } from '@/lib/session';

function makeSession(user: Record<string, unknown>) {
  return {
    user: { id: 'user-1', name: 'Test', email: 'test@test.com', ...user },
    session: { id: 'session-1', token: 'token', userId: 'user-1' },
  };
}

describe('session', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
  });

  describe('requireSession', () => {
    it('redirects to /login when there is no session', async () => {
      mockGetSession.mockResolvedValue(null);

      await expect(requireSession()).rejects.toThrow('NEXT_REDIRECT:/login');
      expect(mockRedirect).toHaveBeenCalledWith('/login');
      expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
    });

    it('deletes sessions and redirects a banned user to /login?reason=banned', async () => {
      mockGetSession.mockResolvedValue(makeSession({ role: 'member', banned: true }));

      await expect(requireSession()).rejects.toThrow('NEXT_REDIRECT:/login?reason=banned');
      expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(mockRedirect).toHaveBeenCalledWith('/login?reason=banned');
    });

    it.each([false, null, undefined])('returns the session when banned is %s', async (banned) => {
      const session = makeSession({ role: 'member', banned });
      mockGetSession.mockResolvedValue(session);

      await expect(requireSession()).resolves.toBe(session);
      expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
      expect(mockRedirect).not.toHaveBeenCalled();
    });
  });

  describe('requireRole', () => {
    it.each(['owner', 'admin', 'member'])(
      'redirects a banned %s to /login?reason=banned before the role check',
      async (role) => {
        mockGetSession.mockResolvedValue(makeSession({ role, banned: true }));

        await expect(requireRole(['owner', 'admin', 'member'])).rejects.toThrow(
          'NEXT_REDIRECT:/login?reason=banned'
        );
        expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
        expect(mockRedirect).toHaveBeenCalledTimes(1);
        expect(mockRedirect).toHaveBeenCalledWith('/login?reason=banned');
      }
    );

    it('returns the session for an allowed role', async () => {
      const session = makeSession({ role: 'admin', banned: false });
      mockGetSession.mockResolvedValue(session);

      await expect(requireRole(['owner', 'admin'])).resolves.toBe(session);
      expect(mockRedirect).not.toHaveBeenCalled();
    });

    it('redirects a disallowed role to /', async () => {
      mockGetSession.mockResolvedValue(makeSession({ role: 'member', banned: false }));

      await expect(requireRole(['owner'])).rejects.toThrow('NEXT_REDIRECT:/');
      expect(mockRedirect).toHaveBeenCalledWith('/');
      expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
    });

    it('redirects to /login when there is no session', async () => {
      mockGetSession.mockResolvedValue(null);

      await expect(requireRole(['owner'])).rejects.toThrow('NEXT_REDIRECT:/login');
      expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
    });

    it('redirects a role outside the allowed list to /', async () => {
      mockGetSession.mockResolvedValue(makeSession({ role: 'superuser', banned: false }));

      await expect(requireRole(['owner', 'admin', 'member'])).rejects.toThrow('NEXT_REDIRECT:/');
      expect(mockRedirect).toHaveBeenCalledWith('/');
    });

    it('treats a missing role as member', async () => {
      const session = makeSession({ banned: null });
      mockGetSession.mockResolvedValue(session);

      await expect(requireRole(['member'])).resolves.toBe(session);
    });
  });
  describe('getActiveSession', () => {
    it('returns null when there is no session', async () => {
      mockGetSession.mockResolvedValue(null);

      await expect(getActiveSession()).resolves.toBeNull();
      expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
      expect(mockRedirect).not.toHaveBeenCalled();
    });

    it('returns null and revokes sessions for a banned user without redirecting', async () => {
      mockGetSession.mockResolvedValue(makeSession({ role: 'member', banned: true }));

      await expect(getActiveSession()).resolves.toBeNull();
      expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(mockRedirect).not.toHaveBeenCalled();
    });

    it.each([false, null, undefined])('returns the session when banned is %s', async (banned) => {
      const session = makeSession({ role: 'member', banned });
      mockGetSession.mockResolvedValue(session);

      await expect(getActiveSession()).resolves.toBe(session);
      expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('isBannedSession', () => {
    it.each([
      [true, true],
      [false, false],
      [null, false],
      [undefined, false],
    ])('banned=%s -> %s', (banned, expected) => {
      expect(isBannedSession(makeSession({ banned }) as never)).toBe(expected);
    });
  });
});
