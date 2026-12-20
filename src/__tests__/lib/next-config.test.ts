// @vitest-environment node
// D-12: Next 16.5 agent features stay off. agentRules writes a managed
// AGENTS.md block during next dev; experimental.agentUpgrade adds an upgrade
// block in dev and an upgrade nudge during next build (including on Vercel).
// SEC-05 (42-06) adds its image-optimizer guard to this same file.
// Phase 43: the 10mb Server Action body limit override is removed (uploads use POST /api/photos).
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import nextConfig from '../../../next.config';

// SEC-04 / D-13: site-wide security headers from next.config headers().
describe('security headers (SEC-04, D-13)', () => {
  const PLACEHOLDER = '/api/images/placeholder/abc';
  const CSP_SOURCE = '/:path((?!api/images/placeholder/).*)';

  // Same matcher options Next uses for config headers.
  function matches(source: string, pathname: string): boolean {
    return Boolean(
      getPathMatch(source, { strict: true, removeUnnamedParams: true })(pathname),
    );
  }

  async function effectiveHeaders(pathname: string) {
    const rules = await nextConfig.headers!();
    const out: Record<string, string> = {};
    for (const r of rules) {
      if (!matches(r.source, pathname)) continue;
      for (const h of r.headers) out[h.key] = h.value;
    }
    return out;
  }

  // '/:path*' under this strict matcher does not match bare '/', so a normal
  // page path stands in for the site-wide union; '/' is checked live under
  // next start (Phase 50-04 SUMMARY).
  const rule = () => effectiveHeaders('/photos');

  it('has two rules: all paths, and enforced CSP excluding the placeholder (IN-01, D-11)', async () => {
    const rules = await nextConfig.headers!();
    expect(rules.map((r) => r.source)).toEqual(['/:path*', CSP_SOURCE]);
    expect(rules[0].headers.map((h) => h.key).sort()).toEqual(
      [
        'Content-Security-Policy-Report-Only',
        'Permissions-Policy',
        'Referrer-Policy',
        'X-Content-Type-Options',
        'X-Frame-Options',
      ].sort(),
    );
    expect(rules[1].headers).toEqual([
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
    ]);
  });

  it('enforced CSP rule matches every path except the placeholder route', () => {
    for (const p of ['/', '/photos', '/dashboard/photos/x', '/api/images/abc', '/api/images/placeholder']) {
      expect(matches(CSP_SOURCE, p), p).toBe(true);
    }
    for (const p of [PLACEHOLDER, '/api/images/placeholder/abc-def']) {
      expect(matches(CSP_SOURCE, p), p).toBe(false);
    }
  });

  it('the all-paths rule still matches the placeholder', () => {
    for (const p of ['/photos/x', PLACEHOLDER]) {
      expect(matches('/:path*', p), p).toBe(true);
    }
  });

  it('placeholder gets the five headers without the site-wide enforced CSP', async () => {
    const h = await effectiveHeaders(PLACEHOLDER);
    expect(Object.keys(h).sort()).toEqual(
      [
        'Content-Security-Policy-Report-Only',
        'Permissions-Policy',
        'Referrer-Policy',
        'X-Content-Type-Options',
        'X-Frame-Options',
      ].sort(),
    );
  });

  it('sets the six expected headers', async () => {
    const h = await rule();
    expect(Object.keys(h).sort()).toEqual(
      [
        'Content-Security-Policy',
        'Content-Security-Policy-Report-Only',
        'Permissions-Policy',
        'Referrer-Policy',
        'X-Content-Type-Options',
        'X-Frame-Options',
      ].sort(),
    );
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(h['Permissions-Policy']).toBe(
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
    );
    expect(h['Content-Security-Policy']).toBe("frame-ancestors 'none'");
  });

  it('has a Report-Only CSP without eval, frame-ancestors or reporting endpoints', async () => {
    const csp = (await rule())['Content-Security-Policy-Report-Only'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(csp).not.toMatch(/(^|\s)'unsafe-eval'/);
    expect(csp).not.toContain('frame-ancestors');
    expect(csp).not.toContain('report-uri');
    expect(csp).not.toContain('report-to');
  });

  it('sets no HSTS or Cache-Control', async () => {
    const keys = Object.keys(await rule());
    expect(keys).not.toContain('Strict-Transport-Security');
    expect(keys).not.toContain('Cache-Control');
  });

  it('keeps existing config and removes the dormant proxy file', async () => {
    expect(nextConfig.images?.unoptimized).toBe(true);
    expect(await nextConfig.redirects!()).toHaveLength(3);
    expect(existsSync(path.join(process.cwd(), 'src', 'proxy.ts'))).toBe(false);
  });
});

describe('next.config agent features (D-12)', () => {
  it('disables the managed AGENTS.md rules block', () => {
    expect(nextConfig.agentRules).toBe(false);
  });

  it('disables the agent upgrade nudge', () => {
    expect(nextConfig.experimental?.agentUpgrade).toBe(false);
  });

  it('uses the default Server Action body limit (Phase 43)', () => {
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBeUndefined();
  });
});

// SEC-05 (D-10): /_next/image is never used: every <Image> loads a pre-made R2
// derivative through /api/images, so the optimizer stays disabled with no
// remote sources. The only extra key allowed is the A1 fallback
// `localPatterns: []` (applied in 42-08 only if the Vercel preview probe
// still returns an image).
describe('next.config images (SEC-05)', () => {
  it('disables the /_next/image optimizer', () => {
    expect(nextConfig.images?.unoptimized).toBe(true);
  });

  it('has no remotePatterns, formats, domains, loader or qualities', () => {
    const extraKeys = Object.keys(nextConfig.images ?? {}).filter(
      (key) => key !== 'unoptimized' && key !== 'localPatterns',
    );
    expect(extraKeys).toEqual([]);
  });

  it('allows localPatterns only as the empty A1 fallback', () => {
    const localPatterns = nextConfig.images?.localPatterns;
    if (localPatterns !== undefined) {
      expect(localPatterns).toEqual([]);
    }
  });
});
