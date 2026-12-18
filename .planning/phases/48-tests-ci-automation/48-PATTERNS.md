# Phase 48: Tests, CI & Automation - Pattern Map

**Mapped:** 2026-12-17
**Files analyzed:** 17 new/modified
**Analogs found:** 15 / 17 (2 use RESEARCH.md YAML, no in-repo analog)

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match |
|---|---|---|---|---|
| `.github/workflows/ci.yml` (add `build` job, persist-credentials, header) | config (CI) | batch | itself (`quality` job) | exact |
| `.github/workflows/audit.yml` (new) | config (CI) | batch/scheduled | `ci.yml` header/pins | role-match |
| `.github/dependabot.yml` (reword header) | config | n/a | itself | exact |
| `renovate.json` (delete) | config | n/a | n/a | n/a |
| `package.json` + `bun.lock` (`overrides.effect`) | config | n/a | n/a (no `overrides` today) | none |
| `src/__tests__/setup.ts` (warning collector) | test setup | event-driven | itself (afterAll block) | exact |
| `src/__tests__/lib/recipes-slug-guard.test.ts` (new) | test | request-response | `src/__tests__/lib/recipes-fd-limit.test.ts` | exact |
| `src/__tests__/api/images-auth.test.ts` (4 top-ups) | test | request-response | itself | exact |
| `src/__tests__/api/photos-upload-validation.test.ts` (formData 400, 201 shape; optional) | test | request-response | itself | exact |
| `src/__tests__/lib/session.test.ts` (no-session requireRole, unknown role) | test | request-response | itself | exact |
| `src/__tests__/production-bugs.test.ts` (delete scans) | test | n/a | itself | exact |
| `src/__tests__/prod-readiness.test.ts` (delete/replace scans) | test | n/a | itself | exact |
| memorial `generateMetadata` test (new, e.g. `src/__tests__/lib/memorial-metadata.test.ts`) | test | request-response | `src/__tests__/lib/page-titles.test.ts` | exact |
| `src/__tests__/lib/package-hygiene.test.ts` (adjust for `overrides`) | test | static | itself | exact |
| workflow persist-credentials guard (optional tiny vitest scan) | test | static | `package-hygiene.test.ts` DEPS-12 ci.yml scan | role-match |
| `.planning/{REQUIREMENTS,ROADMAP,STATE}.md` | docs | n/a | 2026-12-15 backup-decision wording in STATE.md | role-match |

## Pattern Assignments

### `.github/workflows/ci.yml` (config, batch)

**Analog:** itself. Copy the `quality` job's step shape for the new `build` job (job `name: prisma validate · build`, keep `lint · typecheck · test` unchanged).

**Pins and steps to copy verbatim** (ci.yml lines 29-61):
```yaml
      - name: Checkout
        uses: actions/checkout@df4cb1c069e1874edd31b4311f1884172cec0e10 # v6.0.3
        # ADD: with: persist-credentials: false   (both jobs, D-03)
      - name: Set up Bun
        uses: oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0
        with:
          bun-version: 1.4.5
      - name: Set up Node
        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 26.x
      - name: Install dependencies
        run: bun install --frozen-lockfile
```
Job-level `env:` block (lines 21-28) is the pattern for the placeholder comment; the build job adds `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXT_TELEMETRY_DISABLED` (full YAML in RESEARCH.md "ci.yml build job"). Keep `DATABASE_URL` unset. Use `bun run build`, not `bunx --bun next build`. Header comment lines 3-8 must be rewritten (says "deliberately does NOT build").

**Coupling to preserve:** `package-hygiene.test.ts` DEPS-12 regexes `uses: actions/setup-node@<sha> # vX.Y.Z` and the first `node-version:` line in ci.yml equals `engines.node` (`26.x`). Both jobs must use `26.x` and the SHA-pinned form or that test breaks.

---

### `.github/workflows/audit.yml` (new, scheduled batch)

**Analog:** `ci.yml` top-level structure (lines 10-20): `on`, `concurrency` group keyed by `github.ref`, `permissions: contents: read`. No in-repo analog for `schedule`/`workflow_dispatch` or `bun audit`; use RESEARCH.md "audit.yml" YAML as written (two steps: informational `bun audit || true`, then gate `bun audit --audit-level=high`). Checkout with `persist-credentials: false`, setup-bun pin only (no Node, no install). No `paths:` filter. Job `name: audit`.

---

### `.github/dependabot.yml` (config)

Reword header lines 2-4 (currently "handled by Renovate (see renovate.json)"). Keep `open-pull-requests-limit: 0` (lines 12-16) unchanged. Replacement text in RESEARCH.md "Docs Touched".

---

### `package.json` / `bun.lock` (config) - NO ANALOG

No `overrides` key exists. Add `"overrides": { "effect": "3.22.6" }` as sibling of `dependencies`. Commit with `bun.lock`.

**Test coupling:** `package-hygiene.test.ts` lines 52-61 ("resolutions policy (DEPS-04)") only asserts `pkg.resolutions` is undefined, and its comment says "No override may force a version onto the dependency graph". The new `overrides` key does not fail the assertion (it checks `resolutions`, not `overrides`), but the comment is now false. Planner should reword the comment and optionally add an assertion that `overrides` is exactly `{ effect: '3.22.6' }` with a removal-condition comment (matches the D-09 STATE.md note). Also stale: comments "Renovate security PRs may bump..." (line 25) and "Renovate may bump the major" (~line 87): reword to "a manual bump may".

---

### `src/__tests__/setup.ts` (test setup, QUAL-03)

**Analog:** itself. Existing imports line 12-13 and lifecycle hooks (end of file):
```ts
import { beforeAll, afterEach, afterAll, vi } from 'vitest';
...
beforeAll(() => server.listen({ onUnhandledFrame: 'warn' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```
Add the collector from RESEARCH.md "QUAL-03" (`process.on('warning', ...)` + an `afterAll` that awaits `setImmediate` and asserts `storageWarnings` is empty). `afterAll` is already imported. Note `expect` must be added to the vitest import. Do NOT add `--no-experimental-webstorage` or any warning filter.

---

### `src/__tests__/lib/recipes-slug-guard.test.ts` (new, QUAL-01 real gap)

**Analog:** `src/__tests__/lib/recipes-fd-limit.test.ts` (fs/promises mock BEFORE import of `@/lib/recipes`).

**Mock + import pattern** (lines 1, 18-35, 37):
```ts
import { describe, it, expect, vi } from "vitest";
vi.mock("fs/promises", () => ({
  default: {
    readdir: vi.fn(async () => [...]),
    readFile: vi.fn(async (filePath: string) => `---\ntitle: ...\ncategory: Test\nstatus: published\norder: 1\n---\nBody`),
  },
}));
import { getPublishedRecipes, READ_CONCURRENCY } from "@/lib/recipes";
```
For the guard test, import `getRecipeBySlug` instead, and hoist the `readFile` mock via `vi.hoisted` so assertions can reach it (`expect(readFile).not.toHaveBeenCalled()`).

**Code under test** (`src/lib/recipes.ts:208-239`):
```ts
export async function getRecipeBySlug(slug: string): Promise<Recipe | null> {
  if (!slug || slug.startsWith("_") || slug.includes("/") || slug.includes("\\") || slug.includes("..")) return null;
  const filePath = path.join(RECIPES_DIR, `${slug}.mdx`);
  const resolvedPath = path.resolve(filePath);
  if (!resolvedPath.startsWith(path.resolve(RECIPES_DIR) + path.sep)) return null;
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    ...
    if (frontmatter.status === "draft" && !includeDrafts()) return null;
    return { slug, frontmatter, content };
  } catch { ...
```
Case list is in RESEARCH.md "Recipe slug test design". Use `vi.stubEnv('NODE_ENV','production')` for the draft case. Second `startsWith` check is unreachable; note in a comment, do not contort. Real-file case (`almond-cookies`) goes in a separate file or `vi.importActual` since the module-level mock is file-wide.

---

### `src/__tests__/api/images-auth.test.ts` (extend, QUAL-01)

**Analog:** itself. Harness at lines 1-60 to reuse as-is:
```ts
vi.mock('@/lib/images', () => ({
  resolveImageKey: (id: string, size: string) => `derived/${id}-${size}.webp`,
  getS3Client: () => ({ send: (...args: unknown[]) => mockSend(...args) }),
}));
function call(photoId: string, size?: string) { ... GET(req, { params: Promise.resolve({ path: [photoId] }) }) }
mockSend.mockResolvedValue({ Body: body(), ContentType: 'image/webp' });
```
Insert new cases in `describe('cache headers (SEC-02)')` (line 102) beside the NoSuchKey case (line 164-166):
```ts
mockSend.mockRejectedValue(Object.assign(new Error('x'), { name: 'NoSuchKey' }));
```
New cases: `name: 'NotFound'`, `$metadata: { httpStatusCode: 404 }`, `size` absent/invalid -> `-medium` key (inspect `mockSend` call arg `Key`), `ContentType` absent -> `image/webp`, passthrough.

---

### `src/__tests__/lib/session.test.ts` (extend, QUAL-01)

**Analog:** itself. Harness lines 1-31 (`mockGetSession`, `mockRedirect` throwing `NEXT_REDIRECT:<url>`, `makeSession`). Add inside `describe('requireRole')`:
```ts
mockGetSession.mockResolvedValue(null);
await expect(requireRole(['owner'])).rejects.toThrow('NEXT_REDIRECT:/login');
```
plus unknown-role string -> `/`.

---

### Memorial `generateMetadata` test (new; replaces 7 SEO scans in prod-readiness)

**Analog:** `src/__tests__/lib/page-titles.test.ts` (lines 1-33): `// @vitest-environment node`, `import '../mocks/prisma'`, then
```ts
import { generateMetadata as albumMetadata } from '@/app/(public)/photos/[album]/page';
const meta = await albumMetadata({ params: Promise.resolve({ album: '...' }) });
```
Mock `@/lib/photo-queries` and `next/server` `connection` per RESEARCH.md. Write it BEFORE deleting the scans (D-10 ordering).

---

### `production-bugs.test.ts` / `prod-readiness.test.ts` (deletes/replaces)

Verdict table is in RESEARCH.md "Tautology Audit" (not repeated). Excerpts of source-scan style to remove, from production-bugs.test.ts: `describe('Photo upload validation')` at :296 (the `route validates bytes` scan; keep `sniffImageType` test) and `describe('Cache Components dynamic rendering correctness')` at :362 (delete only after the CI `build` job exists). Imports at :13-15 (`fs`, `path`) become unused after deletion; lint will flag, remove them. Cited covering tests to name in commits: `photos-upload-validation.test.ts`, `images.test.ts:146`, `images-auth.test.ts`, `robots-sitemap.test.ts`, `invite-validate.test.ts`.

---

### Optional workflow guard test (persist-credentials)

**Analog:** `package-hygiene.test.ts` DEPS-12 block (lines 95-107): `// @vitest-environment node`, `fs.readFileSync(path.resolve(ROOT, '.github/workflows/ci.yml'), 'utf8')` then regex. Extend to iterate `.github/workflows/*.yml`: each `actions/checkout@` use is followed by `persist-credentials: false`; each `uses:` is a 40-hex SHA pin. A deliberate guardrail (D-11), fits the existing style.

## Skim result: three assumed-guardrail files (research A3)

- **`noindex-metadata.test.ts` (37 lines): PARTIAL STAND-IN.** It regex-scans layout/page source for `robots: { index: false, follow: false }` and `not.toMatch(/index:\s*false/)`. It never evaluates the exported `metadata`. Behavioural replacement is cheap: import `metadata` from `@/app/(auth)/layout`, `(dashboard)/layout`, `my-menu/page` and assert `metadata.robots` equals `{ index: false, follow: false }`; for the indexable pages assert `robots?.index !== false` (for pages with `generateMetadata`, call it like `page-titles.test.ts`). The "use client" check on the auth layout is a legitimate structural guard. Recommend: replace the noindex assertions behaviourally (low risk), keep as optional/discretion; the memorial `generateMetadata` test already covers one of the indexable pages. It is not part of D-10's named targets, so classify as planner discretion.
- **`next-config.test.ts` (106 lines): behavioural, keep.** Imports the real `next.config` and evaluates `headers()`, `redirects()`, `images`, `experimental`. Only `existsSync(src/proxy.ts)` is a structural check (deliberate). No stand-in scans.
- **`package-hygiene.test.ts` (108 lines): policy guardrail, keep**, but needs the three edits listed under `package.json` above (overrides comment, two "Renovate" comments). The ci.yml read (DEPS-12) is a deliberate cross-file consistency guard, not a stand-in.

## Shared Patterns

### Hermetic CI env
**Source:** `ci.yml` lines 21-28 comment. Placeholders only, no secrets, `DATABASE_URL` unset (keeps `neon-connection.test.ts` skipped and makes missing `connection()` fail the build).

### Action pinning
**Source:** `ci.yml` lines 29-45. Full 40-char SHA plus `# vX.Y.Z` comment; `permissions: contents: read`; `concurrency` group by `github.ref`. Apply to `ci.yml` build job and `audit.yml`.

### Route-test harness
**Source:** `images-auth.test.ts` lines 1-60 and `session.test.ts` lines 1-31: `vi.mock('@/lib/auth', ...)` with `auth.api.getSession`, `next/headers`, `next/navigation` redirect throwing `NEXT_REDIRECT:<url>`, then `import '../mocks/prisma'; import { prismaMock } from '../mocks/prisma'`, `beforeEach(() => vi.clearAllMocks())`. Apply to every new route/lib test that touches session or Prisma.

### Source-scan test style (for deliberate guardrails only)
**Source:** `package-hygiene.test.ts` lines 1-6: `// @vitest-environment node`, `node:fs`/`node:path`, `ROOT = process.cwd()`.

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| `.github/workflows/audit.yml` | CI | scheduled | No schedule/audit workflow exists; use RESEARCH.md YAML (structure from `ci.yml`) |
| `package.json` `overrides` | config | n/a | No existing overrides/resolutions; use RESEARCH.md D-09 verification |

## Metadata

**Analog search scope:** `.github/`, `src/__tests__/{api,lib,mocks}`, `src/lib/recipes.ts`, `src/__tests__/setup.ts`
**Files read:** ci.yml, dependabot.yml, setup.ts, recipes-fd-limit, recipes.ts (slug guard), session.test (head), images-auth.test (head + outline), page-titles.test (head), production-bugs.test (outline), noindex-metadata, next-config, package-hygiene tests
**Pattern extraction date:** 2026-12-17
