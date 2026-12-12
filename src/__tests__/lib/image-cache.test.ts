// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  PUBLIC_IMAGE_HEADERS,
  AUTH_IMAGE_HEADERS,
  NO_STORE_HEADERS,
} from '@/lib/image-cache';

describe('image-cache headers (SEC-02)', () => {
  it('PUBLIC_IMAGE_HEADERS bounds browser and CDN caching', () => {
    expect(PUBLIC_IMAGE_HEADERS).toEqual({
      'Cache-Control': 'public, max-age=300',
      'Vercel-CDN-Cache-Control': 'public, max-age=3300',
    });
  });

  it('AUTH_IMAGE_HEADERS is private, no-store, noindex with no CDN keys', () => {
    expect(AUTH_IMAGE_HEADERS).toEqual({
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    });
    expect(Object.keys(AUTH_IMAGE_HEADERS).some((k) => /cdn/i.test(k))).toBe(false);
  });

  it('NO_STORE_HEADERS is no-store', () => {
    expect(NO_STORE_HEADERS).toEqual({ 'Cache-Control': 'no-store' });
  });

  it('no value contains immutable or stale-while-revalidate', () => {
    const all = [PUBLIC_IMAGE_HEADERS, AUTH_IMAGE_HEADERS, NO_STORE_HEADERS]
      .flatMap((h) => Object.values(h))
      .join(' ');
    expect(all).not.toMatch(/immutable|stale-while-revalidate/);
  });
});
