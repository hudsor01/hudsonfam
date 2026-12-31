// @vitest-environment node
// REVIEW-04: the owner hears about a send when it arrives, once, and junk can't use up the day's email.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const { tasks, send } = vi.hoisted(() => ({ tasks: [] as (() => Promise<void>)[], send: vi.fn() }));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: (task: () => Promise<void>) => tasks.push(task),
}));
vi.mock('@/lib/email', () => ({ sendNoticeEmail: (...a: unknown[]) => send(...a) }));

import { prismaMock } from '../mocks/prisma';
import { NOTICE_DAILY_MAX, tellOwner } from '@/lib/owner-notice';

const OWNER = 'owner@example.test';
const counts = new Map<string, number>();
const run = async () => {
  for (const task of tasks.splice(0)) await task();
};

beforeEach(() => {
  vi.resetAllMocks();
  counts.clear();
  tasks.length = 0;
  vi.stubEnv('OWNER_EMAIL', OWNER);
  send.mockResolvedValue({ ok: true, id: 'x' });
  prismaMock.$queryRaw.mockImplementation(async (_q: unknown, _id: string, key: string) => {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return [{ count: counts.get(key) }];
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('emails after the answer, once for all the photos of a send', async () => {
  for (let i = 0; i < 10; i++) tellOwner({ via: 'relative', send: 'u1|a', from: 'Ann' });
  expect(send).not.toHaveBeenCalled();
  await run();
  expect(send.mock.calls).toEqual([[OWNER, 'u1|a', 'Ann']]);
});

it('emails again for the next send', async () => {
  tellOwner({ via: 'relative', send: 'u1|a' });
  tellOwner({ via: 'relative', send: 'u1|b' });
  await run();
  expect(send).toHaveBeenCalledTimes(2);
});

it('stops at the daily limit on the Share page, and still tells about relatives', async () => {
  for (let i = 0; i < NOTICE_DAILY_MAX + 5; i++) tellOwner({ via: 'share', send: `item${i}` });
  await run();
  expect(send).toHaveBeenCalledTimes(NOTICE_DAILY_MAX);
  tellOwner({ via: 'relative', send: 'u1|a' });
  await run();
  expect(send).toHaveBeenCalledTimes(NOTICE_DAILY_MAX + 1);
});

it('a failure is logged without the address and never thrown', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  send.mockResolvedValueOnce({ ok: false, reason: 'quota' });
  tellOwner({ via: 'share', send: 'a' });
  await run();
  prismaMock.$queryRaw.mockRejectedValueOnce(new Error('db'));
  tellOwner({ via: 'share', send: 'b' });
  await run();
  expect(log).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(log.mock.calls)).not.toContain(OWNER);
});
