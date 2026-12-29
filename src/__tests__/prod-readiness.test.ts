/**
 * prod-readiness.test.ts
 *
 * Production-readiness tests covering:
 * - Invite classification: covered in src/__tests__/lib/invite.test.ts (the validate route was removed in Phase 50 D-19)
 * - v5.0 Prune Guard: a deliberate dead-identifier guardrail (D-11)
 *
 * The Phase 39 dashboard page-identifier source scans were replaced by render
 * tests in Phase 48 (dashboard-collection-pages, dashboard-photos-page,
 * photo-actions, upload-form).
 */

import { describe, it, expect, vi } from 'vitest';
import fs from 'fs/promises';
import path from 'path';

// ============================================================
// Mock setup (must be before imports of modules under test)
// ============================================================

const mockRevalidatePath = vi.fn();
const mockUpdateTag = vi.fn();
const mockRevalidateTag = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  updateTag: (...args: unknown[]) => mockUpdateTag(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
  // Cache Components directives — no-ops (require Next's cacheComponents runtime).
  cacheLife: () => {},
  cacheTag: () => {},
  unstable_cacheLife: () => {},
  unstable_cacheTag: () => {},
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
}));

const mockRequireRole = vi.fn();

vi.mock('@/lib/session', () => ({
  requireRole: (...args: unknown[]) => mockRequireRole(...args),
  getSession: vi.fn(),
  requireSession: vi.fn(),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
    },
  },
}));

// Mock prisma
import './mocks/prisma';

// ============================================================
// Imports of modules under test
// ============================================================

// ============================================================
// 6. v5.0 Prune Guard — Dead-Code Permanence
// ============================================================
//
// Permanently enforces that identifiers pruned during v5.0 (Phase 32+)
// never return to production source. The scan uses pure Node fs — no
// child_process/grep — to avoid Pitfall 2 (grep exit-code-2 masquerading
// as a pass). The src/__tests__/ directory is excluded because:
//   - nav-footer.test.ts contains legitimate negative assertions (e.g.
//     `expect(footerSection).not.toContain('href="/blog"')`)
//   - this guard block itself lists the dead identifier strings
// Scanning __tests__ would cause the guard to self-invalidate.

describe('v5.0 Prune Guard', () => {
  // Path-like identifiers (/blog, /family, lib/blog) are boundary-matched so a
  // legit string like '/family-tree', '/blog-archive', or 'https://x/blog' does
  // NOT false-positive. The bare type identifiers (BlogPost, FamilyUpdate,
  // PostStatus) are specific enough to stay plain substring matches.
  // Boundary: the char after the route must be end-of-string, a quote, a slash,
  // a backtick, or a non-[\w-] char — so '/blog"', "/blog'", '/blog`', '/blog/'
  // and a trailing '/blog' all fire, but '/blog-archive' / '/family-tree' do not.
  const DEAD_IDENTIFIERS: Array<{ label: string; test: (c: string) => boolean }> = [
    { label: 'BlogPost', test: (c) => c.includes('BlogPost') },
    { label: 'FamilyUpdate', test: (c) => c.includes('FamilyUpdate') },
    { label: 'PostStatus', test: (c) => c.includes('PostStatus') },
    { label: 'lib/blog', test: (c) => c.includes('lib/blog') },
    { label: '/blog', test: (c) => /\/blog(?![\w-])/.test(c) },
    // lib/family-tree/family is the family tree's layout module, not the old route.
    { label: '/family', test: (c) => /(?<!lib\/family-tree)\/family(?![\w-])/.test(c) },
    // Phase 50 D-19: the unauthenticated invite-validate route is gone for good.
    { label: '/api/invite/validate', test: (c) => c.includes('/api/invite/validate') },
  ];

  it('no production source file contains any removed v5.0 identifier', async () => {
    const srcDir = path.join(process.cwd(), 'src');

    // Recursively collect all scannable source files, excluding __tests__ directories
    async function collectSourceFiles(dir: string): Promise<string[]> {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const entry of entries) {
        // Skip __tests__ directories to avoid false positives from legitimate
        // negative-assertion tests and from this guard's own identifier array
        if (entry.isDirectory() && entry.name === '__tests__') continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...(await collectSourceFiles(fullPath)));
        } else if (
          entry.isFile() &&
          /\.(ts|tsx|js|jsx|mjs|cjs|css|json|mdx)$/.test(entry.name)
        ) {
          // Scan TS/TSX plus the other content/asset types this app ships
          // (.js/.jsx/.mjs/.cjs scripts, .css globals, .json config, .mdx
          // blog content) so a re-introduced dead route reference in a
          // non-TS source file is still caught. __tests__/ stays excluded.
          files.push(fullPath);
        }
      }
      return files;
    }

    const sourceFiles = await collectSourceFiles(srcDir);
    expect(sourceFiles.length).toBeGreaterThan(0);

    const violations: Array<{ file: string; matches: string[] }> = [];

    for (const filePath of sourceFiles) {
      const content = await fs.readFile(filePath, 'utf-8');
      const matched = DEAD_IDENTIFIERS.filter((d) => d.test(content)).map((d) => d.label);
      if (matched.length > 0) {
        violations.push({ file: filePath.replace(process.cwd() + '/', ''), matches: matched });
      }
    }

    const report = violations
      .map((v) => `  ${v.file}: [${v.matches.join(', ')}]`)
      .join('\n');

    expect(
      violations,
      `v5.0 dead identifiers found in production source — re-introduction detected:\n${report}\n` +
        `Identifiers checked: ${DEAD_IDENTIFIERS.map((d) => d.label).join(', ')}`
    ).toHaveLength(0);
  });
});

describe('Phase 50 D-19 dead route', () => {
  it('the invite validate route file does not exist', async () => {
    const routeFile = path.join(process.cwd(), 'src/app/api/invite/validate/route.ts');
    await expect(fs.access(routeFile)).rejects.toThrow();
  });
});
