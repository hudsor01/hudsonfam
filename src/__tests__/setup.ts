// Vitest (unlike Next.js) does NOT auto-load `.env.local` into process.env, so
// DB-gated integration tests would skip even when a connection string exists.
// Load .env.local (then .env) here. Absent in CI → those tests skip cleanly;
// dotenv never overrides vars already set in the environment.
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env.local', quiet: true });
loadEnv({ quiet: true });

import '@testing-library/jest-dom/vitest';
import { server } from './mocks/server';
import { beforeAll, afterEach, afterAll, expect, vi } from 'vitest';

// `cacheLife()` / `cacheTag()` (the Cache Components directives used by the
// content readers) throw outside Next's `cacheComponents` runtime, which the
// vitest environment doesn't provide. Neutralize just those directives so unit
// tests exercise the data logic; the production build verifies the real cache
// behavior. `revalidatePath` is left intact; action tests mock next/cache
// locally with spies.
vi.mock('next/cache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/cache')>();
  return {
    ...actual,
    cacheLife: () => {},
    cacheTag: () => {},
    unstable_cacheLife: () => {},
    unstable_cacheTag: () => {},
    // The real updateTag and revalidateTag throw outside a Next request store
    // ("static generation store missing"), so every suite that reaches a
    // mutation (e.g. POST /api/photos) would fail. Suites that assert
    // invalidation mock next/cache locally with spies (DATA-08).
    updateTag: () => {},
    revalidateTag: () => {},
  };
});

// QUAL-03 / D-13: the `localStorage is not available` ExperimentalWarning came
// from Node's lazy `localStorage` getter firing without `--localstorage-file`.
// Vitest 5.1.2 `populateGlobal` no longer invokes native lazy getters and
// happy-dom 21 provides `localStorage`, so the cause is gone. This collector
// makes the run fail if the warning ever returns. Do not add
// any Node flag or warning filter to hide it.
const storageWarnings: string[] = [];
function onStorageWarning(warning: Error) {
  if (/localStorage|webstorage/i.test(warning.message)) {
    storageWarnings.push(warning.message);
  }
}
process.on('warning', onStorageWarning);

beforeAll(() => server.listen({ onUnhandledFrame: 'warn' }));
afterEach(() => server.resetHandlers());
afterAll(async () => {
  server.close();
  // Warnings are emitted on nextTick; let them flush before asserting.
  await new Promise((resolve) => setImmediate(resolve));
  process.off('warning', onStorageWarning);
  expect(storageWarnings, 'Node localStorage ExperimentalWarning returned (QUAL-03)').toEqual([]);
});
