// @vitest-environment node
//
// The root layout's metadata title.template ("%s | The Hudson Family") already
// appends the site name to every child route's title. A child title that ends
// with the site name itself renders it twice, e.g.
// "Dads Trips To Japan | Photos | The Hudson Family | The Hudson Family".
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
vi.mock('next/server', () => ({ connection: async () => {} }));
import { prismaMock } from '../mocks/prisma';
import { metadata as rootMetadata } from '@/app/layout';
import { generateMetadata as albumMetadata } from '@/app/(public)/photos/[album]/page';

const APP_DIR = path.resolve(process.cwd(), 'src/app');
const ROOT_LAYOUT = path.join(APP_DIR, 'layout.tsx');
const SITE_SUFFIX = /\|\s*(The\s+)?Hudson Family\s*$/;

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return /^(page|layout)\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('page titles do not repeat the site name (root title.template)', () => {
  it('root layout appends the site name through title.template', () => {
    expect(rootMetadata.title).toMatchObject({ template: '%s | The Hudson Family' });
  });

  it('album generateMetadata returns the album title without the site suffix', async () => {
    prismaMock.collection.findUnique.mockResolvedValue({
      title: 'Dads Trips To Japan',
      description: null,
      kind: 'album',
      photos: [],
    } as never);
    const meta = await albumMetadata({ params: Promise.resolve({ album: 'dads-trips-to-japan' }) });

    expect(meta.title).toBe('Dads Trips To Japan');
    expect(meta.title).not.toMatch(SITE_SUFFIX);
  });

  it('no child route metadata title string contains a " | " section suffix (D-06)', () => {
    const offenders = routeFiles(APP_DIR)
      .filter((file) => file !== ROOT_LAYOUT)
      .flatMap((file) => {
        const source = fs.readFileSync(file, 'utf8');
        return [...source.matchAll(/\btitle:\s*(["'`])((?:(?!\1).)*)\1/g)]
          .map((m) => m[2])
          .filter((title) => title.includes(' | '))
          .map((title) => `${path.relative(process.cwd(), file)}: ${title}`);
      });

    expect(offenders).toEqual([]);
  });

  it('no child route metadata title string ends with the site name', () => {
    const offenders = routeFiles(APP_DIR)
      .filter((file) => file !== ROOT_LAYOUT)
      .flatMap((file) => {
        const source = fs.readFileSync(file, 'utf8');
        return [...source.matchAll(/\btitle:\s*(["'`])((?:(?!\1).)*)\1/g)]
          .map((m) => m[2])
          .filter((title) => SITE_SUFFIX.test(title))
          .map((title) => `${path.relative(process.cwd(), file)}: ${title}`);
      });

    expect(offenders).toEqual([]);
  });
});
