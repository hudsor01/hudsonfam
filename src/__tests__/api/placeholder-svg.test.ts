import { describe, it, expect } from 'vitest';
import { GET } from '@/app/api/images/placeholder/[id]/route';

// Next.js always invokes route handlers with (request, { params }); call GET the
// same way so attacker-controlled ids are actually passed in.
const handler = GET as unknown as (
  request: Request,
  context: { params: Promise<{ id: string }> }
) => Promise<Response>;

async function get(id: string) {
  return handler(new Request('http://localhost/api/images/placeholder/x'), {
    params: Promise.resolve({ id }),
  });
}

describe('GET /api/images/placeholder/[id] (SEC-01)', () => {
  it('does not reflect a script payload', async () => {
    const res = await get('<script>alert(1)</script>');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/svg+xml');
    const body = await res.text();
    expect(body).not.toContain('<script');
    expect(body).not.toContain('alert(1)');
    expect(body).not.toContain('Photo ');
  });

  it('does not reflect an attribute-injection payload', async () => {
    const body = await (await get('</text><foo onload=x>')).text();
    expect(body).not.toContain('onload');
    expect(body).not.toContain('</text><foo');
  });

  it('sends nosniff and a sandboxing CSP', async () => {
    const res = await get('abc');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Content-Security-Policy')).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox"
    );
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(res.headers.get('Vercel-CDN-Cache-Control')).toBe('public, max-age=3300');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
    for (const [, value] of res.headers.entries()) {
      expect(value).not.toContain('immutable');
    }
  });

  it('returns byte-identical output for different ids', async () => {
    const a = await (await get('1')).text();
    const b = await (await get('9f1c2d3e-0000-4000-8000-000000000000')).text();
    expect(a).toBe(b);
  });

  it('renders the constant HF glyph in theme colors', async () => {
    const body = await (await get('anything')).text();
    expect(body).toContain('>HF</text>');
    expect(body).toContain('fill="#f0e7d6"');
    expect(body).toContain('fill="#9a8c7c"');
  });
});
