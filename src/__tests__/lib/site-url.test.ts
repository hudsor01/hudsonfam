// @vitest-environment node
// DATA-07 / D-01: one canonical www origin for every URL the site emits about itself;
// the Google OAuth origin (auth-origins PRODUCTION_URL) deliberately stays on the apex.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('@/components/providers', () => ({ Providers: () => null }));
vi.mock('next/server', () => ({ connection: vi.fn(async () => undefined) }));
vi.mock('@/lib/photo-queries', () => ({ getPublicMemorialPhotos: vi.fn(async () => []) }));

import { SITE_URL } from '@/lib/site';
import { PRODUCTION_URL } from '@/lib/auth-origins';
import { metadata as rootMetadata } from '@/app/layout';
import { generateMetadata as memorialMetadata } from '@/app/(public)/richard-hudson-sr/page';

const root = process.cwd();
const APEX = 'https://thehudsonfam.com';
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const LAYOUT = 'src/app/layout.tsx';
const MEMORIAL = 'src/app/(public)/richard-hudson-sr/page.tsx';

describe('DATA-07 SITE_URL constant', () => {
  it('is the www origin with no trailing slash', () => {
    expect(SITE_URL).toBe('https://www.thehudsonfam.com');
  });

  it('leaves the Google OAuth origin on the apex', () => {
    expect(PRODUCTION_URL).toBe(APEX);
    expect(read('src/lib/auth-origins.ts')).toContain(`PRODUCTION_URL = "${APEX}"`);
  });
});

describe('DATA-07 layout metadata and memorial page', () => {
  it.each([LAYOUT, MEMORIAL])('%s imports SITE_URL and has no apex literal', (file) => {
    const src = read(file);
    expect(src).toContain('import { SITE_URL } from "@/lib/site";');
    expect(src).not.toContain(APEX);
    expect(src).not.toMatch(/const SITE_URL\s*=/);
  });

  it('root metadataBase and openGraph.url use SITE_URL', () => {
    expect(rootMetadata.metadataBase?.toString()).toBe(`${SITE_URL}/`);
    expect((rootMetadata.openGraph as { url?: string } | undefined)?.url).toBe(SITE_URL);
  });

  it('memorial canonical and Open Graph url use SITE_URL', async () => {
    const meta = await memorialMetadata();
    expect(meta.alternates?.canonical).toBe(`${SITE_URL}/richard-hudson-sr`);
    expect((meta.openGraph as { url?: string } | undefined)?.url).toBe(`${SITE_URL}/richard-hudson-sr`);
  });

  it('memorial JSON-LD urls are built from SITE_URL', () => {
    const src = read(MEMORIAL);
    // openGraph.url plus the Person and WebPage JSON-LD urls
    expect(src.match(/url: `\$\{SITE_URL\}\/richard-hudson-sr`/g)).toHaveLength(3);
    expect(src).toContain('url: SITE_URL,');
    expect(src).toContain('item: SITE_URL }');
    expect(src).toContain('item: `${SITE_URL}/richard-hudson-sr` }');
  });
});
