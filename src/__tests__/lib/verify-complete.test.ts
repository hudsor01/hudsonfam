// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const getActiveSession = vi.hoisted(() => vi.fn());
vi.mock('@/lib/session', () => ({ getActiveSession }));

vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));

vi.mock('next/server', () => ({ connection: async () => {} }));

import VerifyCompletePage from '@/app/(auth)/verify/complete/page';

async function target(params: Record<string, string | string[] | undefined>): Promise<string> {
  try {
    await VerifyCompletePage({ searchParams: Promise.resolve(params) });
  } catch (e) {
    return (e as Error).message.replace('NEXT_REDIRECT:', '');
  }
  throw new Error('no redirect');
}

beforeEach(() => {
  getActiveSession.mockReset().mockResolvedValue(null);
});

describe('/verify/complete', () => {
  it.each(['TOKEN_EXPIRED', 'token_expired'])('error=%s -> TOKEN_EXPIRED', async (error) => {
    expect(await target({ error })).toBe('/login?error=TOKEN_EXPIRED');
    expect(getActiveSession).not.toHaveBeenCalled();
  });

  it.each(['INVALID_TOKEN', 'USER_NOT_FOUND', 'INVALID_USER', '<script>', 'https://evil.example', ''])(
    'error=%s -> INVALID_TOKEN',
    async (error) => {
      expect(await target({ error })).toBe('/login?error=INVALID_TOKEN');
      expect(getActiveSession).not.toHaveBeenCalled();
    },
  );

  it('uses the first value of an array error param', async () => {
    expect(await target({ error: ['TOKEN_EXPIRED', 'INVALID_TOKEN'] })).toBe(
      '/login?error=TOKEN_EXPIRED',
    );
  });

  it('session -> /dashboard', async () => {
    getActiveSession.mockResolvedValue({ user: { id: 'u1' } });
    expect(await target({})).toBe('/dashboard');
  });

  it('no session -> /login?verified=1', async () => {
    expect(await target({})).toBe('/login?verified=1');
  });

  it('never follows a callbackURL param', async () => {
    const hostile = { callbackURL: 'https://evil.example' };
    expect(await target(hostile)).toBe('/login?verified=1');
    getActiveSession.mockResolvedValue({ user: { id: 'u1' } });
    expect(await target(hostile)).toBe('/dashboard');
    expect(await target({ ...hostile, error: 'TOKEN_EXPIRED' })).toBe('/login?error=TOKEN_EXPIRED');
  });
});
