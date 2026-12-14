---
phase: 46-remaining-dependency-targets
reviewed: 2026-12-14T09:10:00Z
depth: standard
files_reviewed: 10
files_reviewed_list:
  - .github/workflows/ci.yml
  - .gitignore
  - package.json
  - src/__tests__/components/data-table.test.tsx
  - src/__tests__/lib/msw-harness.test.ts
  - src/__tests__/lib/package-hygiene.test.ts
  - src/__tests__/setup.ts
  - src/app/(dashboard)/dashboard/members/columns.tsx
  - src/components/dashboard/data-table-features.ts
  - src/components/dashboard/data-table.tsx
findings:
  critical: 0
  warning: 4
  info: 5
  total: 9
status: issues_found
---

# Phase 46: Code Review Report

**Reviewed:** 2026-12-14T09:10:00Z
**Depth:** standard
**Files Reviewed:** 10
**Status:** issues_found

## Summary

Scope: diff `origin/main..HEAD`, covering the TanStack Table v8 to v9 migration (`useTable` plus module-scope `tableFeatures`), MSW 3 (`onUnhandledFrame`), Vitest 5, jest-dom 8, `@types/node` 26 with `engines.node: 26.x`, Bun 1.4.5 in CI, removal of the unused deps, and the explicit `dotenv` declaration. Lockfile and CLAUDE.md were excluded as instructed. The intentional holds (react-day-picker, eslint 9.39.4, typescript 6) are not counted as findings.

Verification run during review:
- `vitest run` on the three new or changed test files: 17/17 pass. `tsc --noEmit` is clean. `eslint` on the data-table, members, and test files is clean.
- `useTable` and the table-core v9 internals were checked against the migrated component. Filter and sort function resolution, null handling in `filterFn_includesString` and `sortFn_text`, and the auto-reset rules were all confirmed. I found no incorrect production behaviour.
- Scratch probes (kept outside the repo) showed a v9 behaviour change. The page-index auto-reset after a filter or sort change now runs in a deferred microtask (`tableMemo` → `schedule` → `queueMicrotask`). The new tests assert synchronously and never cover this path (WR-02).

No blockers. The main concerns are:
- CI does not run the tests on the Node major that production now uses.
- The test suite misses the v8 to v9 change in auto-reset timing.
- The shared `DataTable` now has a much smaller function registry, and anything outside it fails silently.
- The pager has an existing accessibility gap, and the new test works around it in a brittle way.

## Fix Outcomes (2026-12-14)

| Finding | Outcome | Commit |
|---|---|---|
| WR-01 | Fixed. `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0` (lightweight tag `v7.2.0` resolves directly to that commit) with `node-version: 26.x`, placed before `bun install`. The DEPS-12 test now requires a SHA-pinned setup-node whose `node-version` equals `engines.node`. Node 26.15.0 is in the actions/node-versions manifest for linux-x64. | e88b837 |
| WR-02 | Fixed. Added two async tests that start on page 2, filter or sort, wait for the reset, and assert page 1. Both fail when `autoResetPageIndex: false` is set. | ecac65d |
| WR-03 | Fixed by registering functions instead of narrowing types. `DataTable` is the shared primitive that CLAUDE.md requires for every table, so narrowing `filterColumn` would push the problem onto each new consumer. The registry now holds the full v8 built-in set (`includesString`, `includesStringSensitive`, `equalsString`, `arrIncludes`, `arrIncludesAll`, `arrIncludesSome`, `equals`, `weakEquals`, `inNumberRange`) plus `inDateRange`, which v9 auto resolution picks for Date values. Sort functions: `alphanumeric`, `alphanumericCaseSensitive`, `text`, `textCaseSensitive`, `datetime`, `basic`. These use the individual `filterFn_*`/`sortFn_*` exports because the aggregate `filterFns`/`sortFns` maps are `@deprecated` in 9.3.1. A test asserts that every name auto resolution can pick is registered. | 1c6d8df |
| WR-04 | Fixed. Added `aria-label` "Previous page"/"Next page". `pagerButtons()` now uses `getByRole('button', { name })`. | dc1e944 |
| IN-01 | Fixed. Added `quiet: true` to both `loadEnv` calls in `src/__tests__/setup.ts` and `prisma.config.ts`. | 1e1c279 |
| IN-02 | Fixed. The check now accepts an exact, `^` or `~` dotenv range at 17.0.0 or higher (via `atLeast`). | 97f74a6 |
| IN-03 | Skipped. The suggested catch-all `http.all('*', ...)` changes network policy for the whole suite. It would also stop MSW from treating any request as unhandled, so the "warns on unhandled request" guard would need redesigning. Pointing the test at a loopback port instead depends on what is listening locally. Neither change is trivial and clearly correct, so this is left for a deliberate harness change. | n/a |
| IN-04 | Fixed. Renamed to `vitest.config.mts` and replaced `__dirname` with `import.meta.dirname`, which was the second native-loader complaint after the rename. The warning is gone. tsconfig already includes `**/*.mts`. No script, ESLint config, CI step or test referenced the filename. Historical `.planning` docs were left as written. | 0fd0fd7 |
| IN-05 | Fixed. Removed the `.env.example` gitignore line (still ignored via `.env*`), the manual `cleanup` hook, and `rows?.length`. | 9f5be3e |

Gate after the fixes, all exit 0: `bun run typecheck`, `bun run lint`, `bun run test` (80 files, 1364 tests, no Vite loader or dotenv output), `bun run build`.

## Warnings

### WR-01: CI tests run on the runner's default Node (22.x), not Node 26, which engines.node now sets for production

**Outcome:** Fixed in e88b837

**File:** `.github/workflows/ci.yml:43-62` (with `package.json:6-8`)
**Issue:** This phase pins production to Node 26 (`engines.node: "26.x"`) and moves `@types/node` to 26. The DEPS-12 parity test only compares the two strings in package.json. CI has no `setup-node` step, and `bun run lint|typecheck|test` runs `eslint`, `tsc` and `vitest` through their `#!/usr/bin/env node` shebangs, so they run on the runner image's Node (22.23.5 per 46-RESEARCH). The result:
- `tsc` accepts Node-26-only APIs via `@types/node@26`, but the code that uses them is tested on Node 22 in CI. It can pass CI and behave differently on Vercel, or the reverse.
- vitest 5 (`^22.12 || ^24 || >=26`), msw 3 (`>=22.12.0`) and jest-dom 8 (`>=22`) all depend on whatever Node the runner image ships. If the image changes, CI breaks with no repo change.

46-09-PLAN records this as a deliberate deferral to Phase 48. It is still an open gap in the gate this phase claims to establish.
**Fix:** Add an SHA-pinned `actions/setup-node` step (owner-approved pin) before `bun install`:
```yaml
      - name: Set up Node
        uses: actions/setup-node@<sha> # vX.Y.Z
        with:
          node-version-file: package.json   # reads engines.node -> 26.x
```
At minimum, add a guard step so CI fails loudly when the versions drift:
```yaml
      - name: Assert Node major matches engines
        run: test "$(node -p 'process.versions.node.split(".")[0]')" = "26"
```

### WR-02: Data-table tests do not cover the v9 auto-reset of the page index, which now runs after a microtask

**Outcome:** Fixed in ecac65d

**File:** `src/__tests__/components/data-table.test.tsx:62-96`
**Issue:** In v8, a filter or sort change reset `pageIndex` during the same update. In v9, `createFilteredRowModel` and `createSortedRowModel` schedule `autoResetPageIndex` through `queueMicrotask`. A scratch probe against the real `MembersDataTable` showed:

| Scenario (start on page 2) | Sync `fireEvent` | After `await act(...)` |
|---|---|---|
| filter `"ali"` | rows: `["No results."]`, footer `1 of 12 rows`, pager hidden | rows: `[Alice]` |
| click "User" sort | `Page 2 of 2` | `Page 1 of 2` |

Production is correct: the microtask runs before paint. The migration's most behaviour-sensitive path, though, has no test. Every existing test starts on page 1, where the reset is a no-op, and they all assert synchronously after `fireEvent`. A v9 regression (for example, `autoResetPageIndex` stops being wired when features are tree-shaken) would leave a user on page 2 with "No results." and no pager to get back. The suite would stay green.
**Fix:** Add async cases that start on page 2:
```tsx
it('returns to page 1 when filtering from page 2', async () => {
  renderTable();
  fireEvent.click(pagerButtons().next);
  fireEvent.change(screen.getByPlaceholderText('Filter members...'), { target: { value: 'ali' } });
  expect(await screen.findByText('Alice')).toBeTruthy();
  expect(bodyRows()).toHaveLength(1);
});

it('returns to page 1 when sorting from page 2', async () => {
  renderTable();
  fireEvent.click(pagerButtons().next);
  fireEvent.click(screen.getByRole('button', { name: 'User' }));
  expect(await screen.findByText(/Page 1 of 2/)).toBeTruthy();
});
```

### WR-03: The shared DataTable's function registry silently disables filtering and sorting outside two string cases

**Outcome:** Fixed in 1c6d8df

**File:** `src/components/dashboard/data-table-features.ts:15-24` (consumed by `src/components/dashboard/data-table.tsx:28-34`)
**Issue:** `DataTable` is the project-wide table primitive. CLAUDE.md requires `data-table.tsx` for all data tables, and `filterColumn?: string` accepts any column. v8 shipped every built-in filter and sort function. The v9 registry now holds only `includesString`, `alphanumeric` and `text`. In table-core 9.3.1:
- `column_getAutoFilterFn` picks `inNumberRange` for numbers, `equals` for booleans, `arrIncludes` for arrays and `weakEquals` otherwise. When the function is not registered it **returns `undefined`**, and `_createFilteredRowModel` then skips that filter (`if (!filterFn) return;`). The filter input appears to work and filters nothing.
- A column that sets `filterFn: 'equals'` or `sortFn: 'datetime'` (or any unregistered name) gets the same silent fallback. Sorting falls back to `sortFn_basic`. The `console.warn` only fires when `NODE_ENV === "development"`, so neither the tests nor production report it.

The members table works today because `name` is a string. The next table that filters on a numeric, boolean or enum-like column will fail silently.
**Fix:** Either register the built-ins any consumer could resolve to automatically:
```ts
import { filterFn_includesString, filterFn_equals, filterFn_weakEquals, filterFn_inNumberRange, filterFn_arrIncludes,
         sortFn_alphanumeric, sortFn_text, sortFn_datetime, sortFn_basic } from "@tanstack/react-table";
// ...
filterFns: { includesString: filterFn_includesString, equals: filterFn_equals, weakEquals: filterFn_weakEquals,
             inNumberRange: filterFn_inNumberRange, arrIncludes: filterFn_arrIncludes },
sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, datetime: sortFn_datetime, basic: sortFn_basic },
```
or narrow the contract and enforce it. For example, type `filterColumn` against string-valued keys of `TData`, and add a test asserting `table.getColumn(filterColumn)!.getFilterFn()` is defined.

### WR-04: The icon-only pager buttons have no accessible name, so the test relies on DOM-sibling traversal

**Outcome:** Fixed in dc1e944

**File:** `src/components/dashboard/data-table.tsx:158-173`; `src/__tests__/components/data-table.test.tsx:43-48`
**Issue:** The Previous and Next `<Button size="icon-xs">` contain only a lucide SVG, with no `aria-label` and no `sr-only` text. Screen readers announce them as "button". The new test cannot query them by role and name, so `pagerButtons()` walks `label.nextElementSibling?.querySelectorAll('button')`. The test therefore depends on the exact sibling layout of the footer `<span>` and `<div>`, and breaks on harmless markup changes such as wrapping the label or adding a page-size selector. The accessibility defect predates this phase, but the new test now depends on it.
**Fix:**
```tsx
<Button variant="outline" size="icon-xs" aria-label="Previous page" ...>
<Button variant="outline" size="icon-xs" aria-label="Next page" ...>
```
```ts
function pagerButtons() {
  return {
    prev: screen.getByRole('button', { name: 'Previous page' }) as HTMLButtonElement,
    next: screen.getByRole('button', { name: 'Next page' }) as HTMLButtonElement,
  };
}
```

## Info

### IN-01: dotenv 17 prints "injected env ... // tip: ..." on every load call

**Outcome:** Fixed in 1e1c279

**File:** `src/__tests__/setup.ts:6-7` (also `prisma.config.ts:5-6`)
**Issue:** dotenv 17 logs by default; verified locally: `◇ injected env (0) from package.json // tip: ◈ encrypted .env [www.dotenvx.com]`. `setup.ts` calls `loadEnv` twice per test worker, and `prisma.config.ts` calls it twice on every Prisma command, including `postinstall`. This phase made `^17` an explicit, test-enforced dependency, so the noise is now part of the declared contract.
**Fix:** `loadEnv({ path: '.env.local', quiet: true }); loadEnv({ quiet: true });` in both files.

### IN-02: The dotenv hygiene test pins a literal major, against the file's own "policy, not a literal" convention

**Outcome:** Fixed in 97f74a6

**File:** `src/__tests__/lib/package-hygiene.test.ts:73-75`
**Issue:** `toMatch(/^\^17\.\d+\.\d+$/)` fails on a Renovate major bump (18.x) or an exact pin (`17.4.2`). Line 27 states that these checks express policy so Renovate PRs pass. What DEPS-15 needs is "dotenv is declared, because prisma.config.ts and setup.ts import it".
**Fix:** `expect(pkg.devDependencies?.dotenv).toMatch(/^[\^~]?\d+\.\d+\.\d+$/)`, or assert a minimum major with `atLeast`.

### IN-03: msw-harness test makes a real network request

**Outcome:** Skipped (see Fix Outcomes)

**File:** `src/__tests__/lib/msw-harness.test.ts:22-26`
**Issue:** With `onUnhandledFrame: 'warn'`, MSW warns and then passes the request through to the real network, so the test performs a live DNS lookup for `msw-harness-unhandled.invalid`. `.invalid` never resolves, but on resolvers that are slow or time out (sandboxed CI, captive DNS) the test hangs until Vitest's timeout. More generally, `setup.ts` loads real `.env.local` credentials (R2, Resend) while unmocked requests go to the network. Only Resend `POST /emails` is guarded.
**Fix:** Use a custom handler that warns but does not pass through, e.g. `onUnhandledFrame({ defaults }) { defaults.warn(); }` combined with a catch-all `http.all('*', () => HttpResponse.error())` registered last, so unmocked traffic never leaves the process.

### IN-04: Vite prints a native-config-loader warning on every Vitest run

**Outcome:** Fixed in 0fd0fd7

**File:** `package.json:74` (vitest 5.1.2; config at `vitest.config.ts`)
**Issue:** Every `vitest run` prints `Your Vite config uses features that are unsupported by configLoader: 'native' ... ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1)`. The warning comes from vite 8.4.1, which is unchanged from main, so it is not new in this phase. It is still a standing warning in CI and local output.
**Fix:** Rename `vitest.config.ts` to `vitest.config.mts`. Do not add `"type": "module"` to the root package.json, because that affects Next and the scripts.

### IN-05: Minor redundancies in the migrated files

**Outcome:** Fixed in 9f5be3e

**File:** `.gitignore:35`; `src/__tests__/components/data-table.test.tsx:51`; `src/components/dashboard/data-table.tsx:119`
**Issue:**
- `.env.example` is already covered by `.env*` on line 34, so that line is dead.
- `afterEach(() => cleanup())` duplicates RTL's automatic cleanup, which is registered because `globals: true`.
- `table.getRowModel().rows?.length`: `rows` is never undefined in v9, so the optional chain is unnecessary.

**Fix:** Delete the redundant `.gitignore` line, drop the manual `cleanup` hook, and use `rows.length`.

---

_Reviewed: 2026-12-14T09:10:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
