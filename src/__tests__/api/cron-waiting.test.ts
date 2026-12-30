// @vitest-environment node
// REVIEW-04: at most one email a day, and only when something is waiting.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const send = vi.fn();
vi.mock('@/lib/email', () => ({ sendWaitingEmail: (...a: unknown[]) => send(...a) }));
const waiting = vi.fn();
vi.mock('@/lib/shared-items', () => ({ waitingCount: () => waiting() }));

import { GET } from '@/app/api/cron/waiting/route';

const SECRET = 'test-only-cron-secret-0123456789';
const call = (authorization = `Bearer ${SECRET}`) =>
  GET(new NextRequest('http://localhost/api/cron/waiting', { headers: { authorization } }));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-31T03:00:00Z') });
  vi.stubEnv('CRON_SECRET', SECRET);
  vi.stubEnv('OWNER_EMAIL', 'owner@example.test');
  send.mockReset().mockResolvedValue({ ok: true, id: 'x' });
  waiting.mockReset().mockResolvedValue(2);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('emails the owner how many are waiting, keyed to the day in Dallas', async () => {
  expect(await (await call()).json()).toEqual({ waiting: 2, sent: true });
  expect(send).toHaveBeenCalledWith('owner@example.test', 2, '2026-12-30');
});

it('sends nothing when nothing is waiting', async () => {
  waiting.mockResolvedValue(0);
  expect(await (await call()).json()).toEqual({ waiting: 0, sent: false });
  expect(send).not.toHaveBeenCalled();
});

it('answers only the scheduler', async () => {
  expect((await call('Bearer wrong')).status).toBe(401);
  vi.stubEnv('CRON_SECRET', '');
  expect((await call('Bearer ')).status).toBe(401);
  expect(waiting).not.toHaveBeenCalled();
});

it('reports a failed send without the address', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  send.mockResolvedValue({ ok: false, reason: 'quota' });
  expect((await call()).status).toBe(502);
  expect(JSON.stringify(log.mock.calls)).not.toContain('owner@example.test');
});
