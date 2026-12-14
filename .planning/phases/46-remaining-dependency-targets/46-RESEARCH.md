# Phase 46: Remaining Dependency Targets - Research

**Researched:** 2026-12-13 (23:30 UTC)
**Domain:** JS dependency upgrades (bun, Next 16, React 19.3, TanStack Table v9, Vitest 5 / MSW 3 / jest-dom 8, ESLint / TypeScript majors)
**Confidence:** HIGH on peer ranges, publish times, code impact (read from registry and tarballs); MEDIUM on bun 1.4 behavior and Vercel install behavior

## Summary

Of the 10 requirements, 7 are plain installs plus small code edits: the minor/patch batch (DEPS-06), vitest 5 (DEPS-08), msw 3 (DEPS-09), jest-dom 8 (DEPS-10), @types/node 26 (DEPS-12), the removals plus dotenv (DEPS-15), and happy-dom (DEPS-11, which is already satisfied). DEPS-07 (react-table 9) is the only real rewrite: `useReactTable` becomes `useTable` with explicit `tableFeatures`. DEPS-13 (eslint 10) and DEPS-14 (TypeScript 7) are blocked by exact peer ranges, so per D-04 they are recorded, not landed.

Five findings the planner must act on:

1. **eslint 10 and TypeScript 7 are both blocked.** Revert those two entries in the owner's `package.json` to `eslint 9.39.4` and `typescript ^6.0.3` before committing (blocker details below).
2. **vitest 5 and jest-dom 8 cannot land in separate green commits.** jest-dom 6.10.0 declares `Assertion<T = any>`, but vitest 5 changed the interface to `Assertion<R, T>`, so `tsc` fails. jest-dom 8.0.0 peers `vitest >=5 <6`. They land atomically in one commit (two plans are fine, but plan 2 must not be committed on its own).
3. **MSW 3 breaks `server.listen({ onUnhandledRequest })`.** The option is now `onUnhandledFrame` (verified in the 3.0.10 tarball). `http`, `HttpResponse` and `RequestHandler` are STILL exported from the root `msw` entry (verified in the tarball), so the handler and test imports need no change.
4. **Three targets are younger than 48h** at research time (D-02): react-day-picker 10.0.3, react-resizable-panels 4.27.3 and lucide-react 1.91.0. Details are in the age table.
5. **happy-dom is already `^21.0.4`** in the committed manifest and installed. `bun audit` shows only the accepted `effect` advisory. DEPS-11 is a verify-only step. The vitest advisory carry-forward is closed by 4.1.12, so no vitest-5 step is needed for the audit.

**Primary recommendation:** Keep D-08 order, but merge vitest 5 and jest-dom 8 into one atomic commit. Treat DEPS-13/14 as a documentation-only plan (revert the two package.json entries, write the blocker and STATE.md re-check). Run the age-gated install of the three young packages last, or after 2026-12-15T12:00Z.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** The owner's `package.json` (working tree at phase start, 2026-12-13) is the target. Where it is newer than REQUIREMENTS.md (msw 3.0.10, eslint 10.17.0, lucide-react 1.91.0, radix-ui 1.8.4, @types/node 26.6.12, react-resizable-panels 4.27.3, react-day-picker 10.0.3, better-auth 1.7.30, next / eslint-config-next 16.5.1, @aws-sdk/client-s3 3.1189.0, postcss 8.5.35), package.json wins and DEPS-06..14 in REQUIREMENTS.md are updated to match before planning ends.
- **D-02:** Every install respects Aikido's 48 h minimum package age (bun only, never bypassed). If a target version is younger than 48 h at execution time, use the newest version that is at least 48 h old and record it; re-check later.
- **D-03:** Remove `motion` (unused; owner reaffirmed removal over the 15.0.2 upgrade now in package.json), `date-fns` and `@tanstack/zod-form-adapter` (both unused). Declare `dotenv` (imported by `prisma.config.ts` and `src/__tests__/setup.ts` but not declared).
- **D-04:** eslint 10 lands only if every plugin `eslint-config-next` pulls in supports it at execution time; TypeScript 7 lands only if `eslint-config-next` and `typescript-eslint` peer ranges allow it. Otherwise record the exact peer-range blocker, keep the current version for that entry in package.json (eslint 9.39.4, typescript 6.0.x), and add a re-check note to STATE.md.
- **D-05:** bun moves to 1.4.5 in this phase: `packageManager`, the CI `setup-bun` pin (`.github/workflows/*.yml`), and the local install. Check the bun release is at least 48 h old.
- **D-06:** @types/node 26 lands with the deployed runtime on Node 26: confirm Vercel offers Node 26, then set it via `engines.node` in package.json (or the project setting). Any Vercel dashboard change happens only on the owner's explicit go. If Vercel does not offer 26, keep @types/node on the runtime's major and record a re-check note.
- **D-07:** One branch (`phase/46-remaining-dependency-targets`), one commit set per upgrade step, each committing `package.json` + `bun.lock` together plus its code/test migrations, with tsc, eslint, the full suite and `next build` green at every step. One PR to main at the end; merge only on the owner's go.
- **D-08:** Suggested step order (planner may refine): minor/patch batch + removals + dotenv (DEPS-06, DEPS-15) -> bun 1.4.5 -> @tanstack/react-table 9 (DEPS-07) -> vitest 5 + happy-dom (DEPS-08, DEPS-11) -> msw 3 (DEPS-09) -> jest-dom 8 (DEPS-10) -> @types/node 26 + runtime (DEPS-12) -> eslint 10 (DEPS-13) -> TypeScript 7 (DEPS-14).

### Claude's Discretion
- Exact plan split and ordering beyond D-08; migration approach per library (follow each library's official migration guide).

### Deferred Ideas (OUT OF SCOPE)
- Phase 45 code-review Info items IN-01..IN-09 (`45-REVIEW.md`) — later quick tasks.
- Phase 44 WR-02/WR-04/WR-05 quick fixes — later quick tasks.
- Resend API keys with Full access (outside this repo) — owner housekeeping.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DEPS-06 | Minor/patch batch + packageManager bun 1.4.5 | Age table, peer ranges (all React 19 compatible), lucide icon audit (all 33 used names exist in 1.91.0), bun section |
| DEPS-07 | @tanstack/react-table 9.3.1; data-table.tsx + columns migrated | v9 migration section (useTable, tableFeatures, ColumnDef generics) |
| DEPS-08 | vitest 5.1.2, suite green | vitest 5 breaking-change audit against this repo |
| DEPS-09 | msw 3.0.10, handlers migrated | `onUnhandledFrame` rename; imports unchanged |
| DEPS-10 | jest-dom 8.0.0, setup migrated | Only breaking change is vitest >=5 peer; couples with DEPS-08 |
| DEPS-11 | happy-dom 21.0.4 | Already in manifest and installed; verify-only |
| DEPS-12 | @types/node 26.6.12 + Vercel runtime major | Vercel offers 26.x; `engines.node` override |
| DEPS-13 | eslint 10.17.0 or recorded blocker | BLOCKED by eslint-plugin-react / -import / -jsx-a11y peers |
| DEPS-14 | typescript 7.0.2 or recorded blocker | BLOCKED by eslint-config-next and typescript-eslint peers (`<6.1.0`) |
| DEPS-15 | Remove motion, date-fns, zod-form-adapter; declare dotenv | Zero imports verified; dotenv usage sites listed |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Dependency resolution / lockfile | Build tooling (bun, local + CI + Vercel install) | — | package.json + bun.lock must move together (`--frozen-lockfile` in CI) |
| Node runtime major (types vs deploy) | Vercel project / `engines.node` | CI runner Node | @types/node major must match the deployed runtime |
| Members table (react-table) | Browser / Client (`"use client"` data-table.tsx) | Server (page passes plain rows) | Table state is client-only |
| Test infra (vitest/msw/jest-dom/happy-dom) | Dev tooling | CI | No production impact; gate is `lint · typecheck · test` |
| Lint/type gates | Dev tooling / CI | `next build` (type check) | eslint/TS versions bounded by eslint-config-next |

## Standard Stack

### Version targets and age gate (checked 2026-12-13T23:29Z; D-02 = 48h)

Publish times from the npm registry (`registry.npmjs.org`). Note: the local `npm` is wrapped by Safe-Chain, which hides versions younger than the minimum age from `npm view ... time`; query the registry directly (curl) when checking age.

| Package | Target | Published (UTC) | Age now | 48h clears at | Status |
|---|---|---|---|---|---|
| react-day-picker | 10.0.3 | 2026-12-13 11:48 | ~11.7h | 2026-12-15 11:48 | **TOO YOUNG** |
| react-resizable-panels | 4.27.3 | 2026-12-12 12:23 | ~35h | 2026-12-14 12:23 | **TOO YOUNG** |
| lucide-react | 1.91.0 | 2026-12-12 06:14 | ~41h | 2026-12-14 06:14 | **TOO YOUNG** |
| postcss | 8.5.35 | 2026-12-11 16:43 | ~55h | passed | ok |
| eslint | 10.17.0 | 2026-12-11 19:40 | ~52h | passed | moot (blocked) |
| @aws-sdk/client-s3 | 3.1189.0 | 2026-12-10 19:44 | ~76h | passed | ok |
| @types/node | 26.6.12 | 2026-12-10 11:38 | ~84h | passed | ok |
| msw | 3.0.10 | 2026-12-08 01:17 | ~5d | passed | ok |
| better-auth | 1.7.30 | 2026-12-07 09:46 | ~6d | passed | ok |
| radix-ui | 1.8.4 | 2026-12-07 20:13 | ~6d | passed | ok |
| next / eslint-config-next / @next/eslint-plugin-next | 16.5.1 | 2026-12-07 12:54-13:04 | ~6d | passed | ok |
| tailwind-merge | 3.7.3 | 2026-12-01 22:37 | ~11d | passed | ok |
| @vitejs/plugin-react | 6.3.1 | 2026-12-02 07:43 | ~11d | passed | ok |
| @types/react | 19.3.3 | 2026-11-25 14:37 | ~18d | passed | ok |
| vitest | 5.1.2 | 2026-11-25 11:52 | ~18d | passed | ok |
| @tanstack/react-form | 1.33.6 | 2026-11-26 13:13 | ~17d | passed | ok |
| @testing-library/jest-dom | 8.0.0 | 2026-11-19 03:09 | ~24d | passed | ok |
| bun | 1.4.5 | 2026-11-19 08:47 (GitHub release) / 08:54 (npm) | ~24d | passed | ok (D-05 satisfied) |
| tailwindcss, @tailwindcss/postcss | 4.3.5 | 2026-11-06 15:16 | ~37d | passed | ok |
| happy-dom | 21.0.4 | 2026-10-20 18:05 | ~54d | passed | ok (already installed) |
| @tanstack/react-table | 9.3.1 | 2026-10-12 16:50 | ~62d | passed | ok |
| react / react-dom | 19.3.1 | 2026-10-14 16:47 | ~60d | passed | ok |
| pg 8.23.1 / @types/pg 8.23.1 / sonner 2.0.8 / @testing-library/dom 10.4.2 / @testing-library/react 16.3.3 / @types/react-dom 19.3.0 | — | 2026-08..09 | >2 mo | passed | ok |
| typescript | 7.0.2 | 2026-07-08 | ~5 mo | passed | moot (blocked) |

**Handling the three young packages (D-02):** The gate holds if execution happens after the "clears at" time. Preferred: sequence them so their step runs last or after 2026-12-15T12:00Z. Otherwise install the newest version of each that is at least 48h old, record the resolved versions in the SUMMARY, and bump later. The planner must make the execute step re-run the age check (`curl -s https://registry.npmjs.org/<pkg> | ... time[<ver>]`) rather than trust this table. Safe-Chain will itself refuse or downgrade young versions locally, so a failed `bun add` of one of these is expected, not a bug. Do not pass `--safe-chain-skip-minimum-package-age`.

### Core (changing in this phase)

| Library | From (installed) | To | Purpose |
|---|---|---|---|
| @tanstack/react-table | 8.21.3 | 9.3.1 | Data tables (peer `react >=18`; deps `@tanstack/table-core 9.3.1`, `@tanstack/react-store ^0.11.2`) |
| vitest | 4.1.12 | 5.1.2 | Test runner (engines node `^22.12 \|\| ^24 \|\| >=26`; peer `vite ^6.4 \|\| ^7 \|\| ^8`) |
| msw | 2.15.0 | 3.0.10 | HTTP mocking (engines node `>=22.12.0`; optional peer typescript `>=5.9`) |
| @testing-library/jest-dom | 6.10.0 | 8.0.0 | Matchers (peer `vitest >=5 <6`, `@testing-library/dom >=10 <11`; engines node `>=22`) |
| happy-dom | 21.0.4 | 21.0.4 | already current |
| @types/node | 25.9.12 | 26.6.12 | Node types (dep `undici-types ~8.9.0`) |
| bun | 1.3.14 | 1.4.5 | Package manager |

Installed vite is 8.4.1, which satisfies vitest 5 (`^8.0.0`) and @vitejs/plugin-react 6.3.1 (`^8.0.0`). [VERIFIED: node_modules + registry]

### Not changing (blocked, D-04)

| Library | Keep | Owner's value to revert |
|---|---|---|
| eslint | 9.39.4 | `10.17.0` -> `9.39.4` |
| typescript | ^6.0.3 (installed 6.0.3) | `^7.0.2` -> `^6.0.3` |

### Unchanged-API minor/patch (peer ranges checked, all accept React 19.3)

next 16.5.1 (peer react `^19.0.0`, node `>=20.9.0`), radix-ui 1.8.4 (react `^19`), @tanstack/react-form 1.33.6, react-resizable-panels 4.27.3, lucide-react 1.91.0, react-day-picker 10.0.3 (react `>=16.8`; depends on `date-fns ^4.1.0` and `@date-fns/tz`, so `date-fns` stays in the lockfile transitively after the direct removal; that is expected), better-auth 1.7.30 (vitest peer `... || ^5.0.0` accepted). [VERIFIED: registry]

### Installation (executor runs these; research did not)

```bash
# step 1 (batch): edit package.json to the owner's manifest minus motion/date-fns/zod-form-adapter,
# eslint/typescript reverted, @tanstack/react-table/vitest/msw/jest-dom/@types/node held at current,
# dotenv added; then
bun install            # Aikido/Safe-Chain enforces the 48h gate; never bypass
bun audit
```

Per-major steps use `bun add [-d] <pkg>@<exact>` so package.json and bun.lock move together.

## Package Legitimacy Audit

slopcheck was not run (read-only research; pip install disallowed in this session). All packages below are existing direct dependencies of this repo or well-known first-party ecosystem packages already in `bun.lock`; versions were checked against `registry.npmjs.org` directly. New-to-repo declaration: `dotenv` (already resolved transitively at 17.4.2 via c12, and imported by repo code).

| Package | Registry | Age | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-------------|-----------|-------------|
| @tanstack/react-table 9.3.1, @tanstack/table-core 9.3.1 | npm | published 2026-10-12 | github.com/TanStack/table | not run | Approved by owner (in manifest); `[ASSUMED]` legitimacy only because slopcheck unavailable |
| @tanstack/react-store ^0.11.2 (new transitive) | npm | — | github.com/TanStack/store | not run | `[ASSUMED]`; planner should list it in the lockfile diff review |
| vitest 5.1.2, msw 3.0.10, @testing-library/jest-dom 8.0.0 | npm | >2 wks | official orgs | not run | Owner's manifest; existing packages |
| dotenv ^17.4.2 | npm | 17.4.2 published 2026-04-12 | github.com/motdotla/dotenv | not run | Already in lockfile; declare only |

**New transitive packages from msw 3 / vitest 5 / table 9** (e.g. `rettime`, `@msw/url`, `until-async`, `obug`, `magic-string ^1.4.5`, `@tanstack/react-store`) will appear in the lockfile diff. The plan should include a lockfile-diff review step listing added packages, and check `bun pm untrusted` (any new lifecycle scripts) after each major.
*Because slopcheck was unavailable, the planner may gate the genuinely new transitive names behind the owner's review of the lockfile diff (already the D-07 practice).*

## Architecture Patterns

### Recommended step/plan structure (refines D-08)

```
Plan 1  Batch: minor/patch + removals (motion, date-fns, zod-form-adapter) + dotenv declared   [DEPS-06 (minus bun + young pkgs), DEPS-15]
Plan 2  bun 1.4.5: packageManager, ci.yml setup-bun pin, local `bun upgrade`/install, lockfile regen [DEPS-06 tail]
Plan 3  react-table 9 + data-table.tsx/columns.tsx migration                                    [DEPS-07]
Plan 4  vitest 5 + jest-dom 8 as ONE atomic commit (happy-dom verified)                         [DEPS-08, DEPS-10, DEPS-11]
Plan 5  msw 3 (setup.ts onUnhandledFrame; keep Resend 500 default handler)                       [DEPS-09]
Plan 6  @types/node 26 + engines.node "26.x" (+ owner-gated Vercel dashboard check)              [DEPS-12]
Plan 7  eslint 10 / TypeScript 7 blockers: revert entries, STATE.md re-check note, REQUIREMENTS notes [DEPS-13, DEPS-14]
Plan 8  Young-package catch-up (react-day-picker 10.0.3, react-resizable-panels 4.27.3, lucide-react 1.91.0) if not yet 48h old at Plan 1
Final   REQUIREMENTS.md DEPS-06..14 text sync (D-01), one PR, bun audit before/after
```

Keep msw (Plan 5) after vitest 5: msw 3 needs only Node >=22.12 and has no vitest coupling, so order is free; msw before vitest also works.

### Pattern: TanStack Table v8 -> v9 for `data-table.tsx` (DEPS-07)

Source: the `skills/migrate-v8-to-v9` docs shipped inside the published `@tanstack/react-table@9.3.1` and `@tanstack/table-core@9.3.1` tarballs (read in this session). `[VERIFIED: registry tarball]`

Current usage (only two files import react-table: `src/components/dashboard/data-table.tsx`, `src/app/(dashboard)/dashboard/members/columns.tsx`): `useReactTable` with `getCoreRowModel/getSortedRowModel/getFilteredRowModel/getPaginationRowModel`, controlled `sorting` + `columnFilters` state, `initialState.pagination.pageSize`, `flexRender`, `header.column.getCanSort()/getToggleSortingHandler()`, `column.getFilterValue()/setFilterValue()`, `table.getFilteredRowModel().rows`, `table.getPageCount()`, `table.getState().pagination.pageIndex`, `previousPage/nextPage/getCanPreviousPage/getCanNextPage`.

Required changes:

| v8 (current) | v9 |
|---|---|
| `useReactTable({...})` | `useTable({ features, columns, data, ... })` |
| `getCoreRowModel()` | removed (core model implicit) |
| `getSortedRowModel()` / `getFilteredRowModel()` / `getPaginationRowModel()` option | `tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel(), columnFilteringFeature, filteredRowModel: createFilteredRowModel(), rowPaginationFeature, paginatedRowModel: createPaginatedRowModel(), filterFns: {...}, sortFns: {...} })` |
| String filter/sort fns by name | register individually imported built-ins, e.g. `filterFn_includesString`, `sortFn_alphanumeric`, `sortFn_text` in the feature slots; unregistered `sortFn: 'auto'` for numeric falls back to a basic comparator |
| `table.getState()` | `table.state` (or `table.store.state`) |
| `ColumnDef<TData, TValue>` | `ColumnDef<TFeatures, TData, TValue>` (prefer inference; export `features` and use `typeof features`) |
| `columns.tsx`: `ColumnDef<MemberRow>[]` | `createColumnHelper<typeof features, MemberRow>()` + `helper.columns([...])` (or `ColumnDef<typeof features, MemberRow>[]`); the shared `features` object must live in a module importable by both files (no `"use client"` boundary issue: both are client modules) |
| `flexRender(def, ctx)` | still works; `<table.FlexRender header={header} />` / `cell={cell}` preferred |
| `RowData` | now `Record<string, any> \| Array<any>`; `MemberRow` is an object type, fine |

Rules to follow from the shipped docs:
- Keep `features`, `columns` and the `[]` data fallback at **module scope** or stable (new `?? []` per render invalidates row models).
- Register `columnFilteringFeature` before filter-dependent slots; place row-model slots after their prerequisite features in `tableFeatures()`.
- Keep controlled `state: { sorting, columnFilters }` paired with `onSortingChange`/`onColumnFiltersChange` (still valid). `initialState.pagination` works because pagination is table-owned.
- The default `useTable` selector subscribes to all registered state; fine for this small table.
- The existing `// eslint-disable-next-line react-hooks/incompatible-library` comment may become an unused directive. Check lint output (`reportUnusedDisableDirectives` defaults to a warning in ESLint 9 flat config); remove it only if lint says it is unused. React Compiler caveat from the v9 docs: do not hide builder-method reads inside compiler-memoized children.
- Do NOT use `@tanstack/react-table/legacy` (`useLegacyTable`): it is deprecated and bundles every feature.
- Pagination display `table.getState().pagination.pageIndex` -> `table.state.pagination.pageIndex`; `table.getFilteredRowModel().rows` stays available when `filteredRowModel` is registered. Verify by `tsc` against installed `dist/index.d.ts`.
- Name drift to check with tsc: `getPageCount`, `nextPage`, `previousPage`, `getCanNextPage`, `getCanPreviousPage`, `getToggleSortingHandler`, `getFilterValue`, `setFilterValue` all appear in the v9 d.ts files (grep-verified in `table-core`).

Tests: there is no existing react-table component test (no `data-table` grep hits in tests). Wave 0 should add a Testing Library test rendering `DataTable` with `memberColumns` data: sort toggle, filter input, pagination (needs > pageSize rows), "No results." row.

### Pattern: Vitest 5 audit against this repo (DEPS-08)

Source: vitest.dev migration page (v5). `[CITED: vitest.dev/guide/migration.html]`. Repo impact:

| v5 change | This repo |
|---|---|
| Node >=22.12, vite >=6.4 peer | Local Node 26.15.0, vite 8.4.1: OK. CI image Ubuntu 24.04 ships Node 22.23.5 (runner-images readme, image 20261129): OK for vitest/msw/eslint but see CI pitfall |
| `clearMocks` default `true` | 156 `vi.*` usages across 78 test files; 34 files use `mockReturnValue/mockResolvedValue`. `mockClear` resets calls, not implementations, so only tests that assert accumulated call history across `it` blocks can break. Keep the default; fix tests rather than setting `clearMocks: false` unless many fail |
| `vi.mock`/`vi.hoisted` must be top-level | Grep found no indented `vi.mock/unmock/hoisted` in `src/__tests__`: OK |
| `Assertion<R, T>` (two params); custom matchers via `vitest.Matchers` | Forces jest-dom 8 (see below) |
| Class mocks inherit implementation prototype | Re-run; low risk |
| `pretty-format` replaces `loupe`; `test.each` titles | Snapshot/`it.each` titles with `%i` etc. unaffected; check any inline snapshots (none known) |
| happy-dom/jsdom: assigning to `globalThis`/`window` updates the DOM impl | Watch tests that stub `window.location`/globals (41-06 happy-dom Radix tests) |
| Config discovery no longer searches parent dirs | `vitest.config.ts` is at repo root: OK |
| `toThrow('')` matches any message | Grep tests for `toThrow('')` during execution |
| Removed entrypoints (`vitest/coverage`, `vitest/environments`, ...) | Config imports only `vitest/config`: OK |
| `sharedViteServer`, `extends` | No `projects`: not applicable |

`vitest.config.ts` and `src/__tests__/setup.ts` need **no** structural change for vitest 5 except what MSW 3 / jest-dom 8 require. `include: ['src/**/*.test.{ts,tsx}']`, `globals: true`, `environment: 'happy-dom'` remain valid. `[ASSUMED]` that no test relies on cross-test call accumulation; the suite run decides.

### Pattern: jest-dom 8 (DEPS-10)

`[VERIFIED: jest-dom 8.0.0 tarball + GitHub release notes]` The single breaking change is dropping vitest < 5 support. `import '@testing-library/jest-dom/vitest'` in `setup.ts` is unchanged (export `./vitest` still exists). The 6.10.0 type file declares `interface Assertion<T = any>`; 8.0.0 declares `interface Assertion<R, T>`, matching vitest 5. **Coupling:** installing vitest 5 with jest-dom 6.10 yields a `tsc` error (interface type-parameter mismatch); installing jest-dom 8 on vitest 4 violates its peer. Therefore DEPS-08 and DEPS-10 land in one commit (`bun add -d vitest@5.1.2 @testing-library/jest-dom@8.0.0` in one invocation). `[VERIFIED: tarball type files]` for the mismatch; the exact tsc error text is `[ASSUMED]`.

### Pattern: MSW 3 (DEPS-09)

`[VERIFIED: msw 3.0.10 tarball exports/d.ts]`; the mswjs.io migration page (fetched through a summarizing tool) claimed `http`/`HttpResponse` moved to `msw/http`, but the published 3.0.10 root `lib/core/index.d.ts` still exports `http`, `HttpResponse`, `RequestHandler`, `passthrough`, `delay`, `bypass`, `getResponse`, so the tarball wins. `msw/http` also exists and works, so either import form compiles.

| Item | Action |
|---|---|
| `src/__tests__/setup.ts`: `server.listen({ onUnhandledRequest: 'warn' })` | Change to `server.listen({ onUnhandledFrame: 'warn' })`. `onUnhandledRequest` no longer exists in 3.0.10 type defs; valid strategies are `'bypass' \| 'warn' \| 'error'` or a callback `({ frame, defaults }) => ...` |
| `handlers.ts` (`http`, `HttpResponse`, `type RequestHandler` from `"msw"`) | No change required. Keep the default `https://api.resend.com/emails` 500 handler (T-45-12) |
| `server.ts` (`setupServer` from `msw/node`) | No change |
| 3 tests import `http, HttpResponse` from `msw` (auth-integration, auth-account-lifecycle, email) | No change |
| `server.listen()` twice or `close()` twice now throws | Only one `listen`/`close` pair exists in setup.ts: OK |
| `worker.stop()` async | Not used |
| Node >=22.12 | CI Node 22.23.5 OK |

Pitfall: the `passthrough` hits in grep are an unrelated `prepare-image.ts` field, not MSW.

### Pattern: bun 1.4.5 (D-05)

- Published 2026-11-19 (GitHub release 08:47Z). 24 days old: satisfies D-05.
- `oven-sh/setup-bun` current release is v2.2.0 (2026-03-14), the SHA the repo already pins (`0c5077e5...`). It downloads by version from GitHub releases, so `bun-version: 1.4.5` should work without changing the action pin. `[ASSUMED]` (not exercised); verify on the first CI run. Do not bump the action SHA (not requested; would need its own age/provenance check).
- `bun.lock` stays `lockfileVersion: 1` (text lockfile). 1.4 changes per the Bun 1.4 blog `[CITED: bun.com/blog/bun-v1.4, partial read]`: SHA-512 hashes now recorded for GitHub/tarball deps (lockfile diff on next install; this repo has no git/tarball deps), default trust only for registry packages, `bun update` also updates transitive deps (do not run bare `bun update`; use `bun add pkg@exact`), new `bun audit fix`, `bun dedupe`, `bun pm diff` (useful for the lockfile-diff review). The blog post was only half read; treat as MEDIUM.
- **Vercel installs with the container's "Bun 1", not `packageManager`** `[CITED: vercel.com/docs/package-managers]`. The `packageManager` bump only affects local/CI. Vercel runs a plain `bun install`; a lockfile generated by 1.4.5 may carry fields an older container Bun does not know. Mitigation: verify the Vercel preview build for the bun-bump commit; fallback is a pinned `installCommand` such as `bunx bun@1.4.5 install` in `vercel.json` (owner decision; not currently present, no `vercel.json` exists).
- Local bun is 1.3.14; the executor upgrades with `bun upgrade` (or `brew`/install script) outside the repo. No project file records the local version beyond `packageManager`.

### Pattern: @types/node 26 + runtime (DEPS-12, D-06)

- Vercel supports Node **26.x (default for new projects)**, 24.x and 22.x. `[CITED: vercel.com/docs/functions/runtimes/node-js/node-js-versions, updated 2026-02-27]`
- Selection: `engines.node` in package.json overrides the project setting (`"engines": { "node": "26.x" }` deploys the latest 26.x), or dashboard Settings -> Build and Deployment -> Node.js Version (owner-gated per D-06).
- The repo has no `engines` field and no `.nvmrc`/`vercel.json`, so the current Vercel project Node setting is **unknown** (Vercel CLI cannot see the project per memory). The plan must first confirm the project's current setting (owner action or a deployment-log `node -v`), then add `"engines": { "node": "26.x" }`. Changing `engines` is a code change and can ship in the PR; the dashboard value is not touched without the owner's go.
- Node 26 has `fetch` behavior differences and an HTTP/1.1 opt-out documented in Vercel's Advanced Node.js page `[CITED]`: smoke-test auth email sends (Resend via fetch), R2 (AWS SDK) and the photo route on a Vercel preview.
- Local Node is already v26.15.0, so local runs already exercise Node 26.
- CI uses the runner's default Node (22.23.5), not Node 26. Types for 26 compile fine under TS 6, but tests run on 22 in CI. If the owner wants CI parity add `actions/setup-node` with node 26 pinned by SHA (new action pin = owner decision; flag only). `bun run <script>` executes `vitest`/`eslint`/`tsc` through their node shebangs, so the system Node is what matters.

### Pattern: unused packages and dotenv (DEPS-15, D-03)

- Re-verified 2026-12-13: zero imports of `motion`, `framer-motion`, `date-fns`, `@tanstack/zod-form-adapter` in `src/`, `scripts/`, `prisma/`, root config files (grep over everything except node_modules/.next/.git/.planning/bun.lock; only `package.json` mentions them). `[VERIFIED: grep]`
- Remove from `dependencies`: `motion` (also drop the owner's 15.0.2 edit), `date-fns`, `@tanstack/zod-form-adapter`. `date-fns` remains in bun.lock as react-day-picker's dependency; that is correct.
- `dotenv` is imported in `prisma.config.ts` (loads at `prisma generate`, i.e. postinstall and Vercel build) and `src/__tests__/setup.ts`. Both resolve today only through a hoisted transitive copy (17.4.2 via c12). Recommendation: declare `"dotenv": "^17.4.2"` in **devDependencies** (matches the resolved version so no re-resolve; `prisma` itself is a devDependency and Vercel installs dev deps). dotenv 18.0.10 is `latest`; do not jump a major in this phase. `[VERIFIED: registry, lockfile]`
- Also scan `bunfig.toml`/scripts: `bun scripts` auto-load `.env`, so scripts do not import dotenv. `[VERIFIED: grep]`

### Pattern: lucide-react and radix-ui

- All 33 lucide names the repo imports exist in 1.91.0 type definitions (extracted the 1.91.0 tarball and checked each of: ArrowUpDown, Camera, Check, CheckIcon, ChevronDownIcon, ChevronLeft(Icon), ChevronRight(Icon), ChevronsUpDown, CircleAlert, CircleCheck, CircleIcon, ExternalLink, FolderPlus, GripVertical(Icon), Heart, Home, Image, LayoutDashboard, Loader2, LogOut, MoreHorizontal(Icon), PanelLeftIcon, SearchIcon, Trash2, Upload, UserCog, Users, X, XIcon). No renames needed; `tsc` confirms at execution. `[VERIFIED: tarball]`
- radix-ui 1.8.4 meta-package: peers React `^19`; no migration guide to follow for a minor within the 1.x line. Run the Radix-heavy tests (41-06 notes: dropdown opened by `pointerDown` only under happy-dom) and a `next build`. `[ASSUMED]` no behavior change; changelog not read.
- React 19.3 (release notes fetched from GitHub): adds `<ViewTransition />`, Fragment refs, `browser()`; notable behavior changes: transitions render independently, new DEV warning for conditional `use()`, Trusted Types integration. No removed APIs. `[CITED: github.com/facebook/react release v19.3.0]` Watch for the new DEV `use()` warning in test output.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Lockfile editing | Hand-editing bun.lock | `bun add pkg@exact` / `bun install` | `--frozen-lockfile` in CI fails on drift |
| Table sorting/filter/pagination logic | custom row models | v9 `createSortedRowModel/createFilteredRowModel/createPaginatedRowModel` | already the library's contract |
| Package age checks | trusting this table | `curl registry.npmjs.org/<pkg>` `time` field at execution | ages move; Safe-Chain also hides young versions from `npm view` |
| Env loading | custom `.env` parsing | declared `dotenv` | already used |
| Peer-range reasoning for eslint/TS | assuming "bun allows it" | read peer ranges + runtime plugin behavior | see blockers |

## Runtime State Inventory

Not a rename/migration phase. Related state, answered explicitly:

| Category | Items Found | Action Required |
|---|---|---|
| Stored data | None: no data stores hold package names | none |
| Live service config | Vercel project Node.js version setting (unknown value); Vercel container "Bun 1" version | read-only confirmation of Node setting; owner go before any dashboard change |
| OS-registered state | None (no launchd/pm2 entries reference the toolchain) | none |
| Secrets/env vars | None affected; `.env.local` loaded by dotenv in `prisma.config.ts` and `setup.ts` unchanged | none |
| Build artifacts | `node_modules`, `.next`, `generated/prisma` regenerate on `bun install` (postinstall `prisma generate`); stale `.next/types` can confuse `tsc` after a Next bump | delete `.next` before the tsc/build verification of each step if tsc shows stale `.next/types` errors |

## Common Pitfalls

### Pitfall 1: Peer ranges are advisory in bun, runtime is not
**What goes wrong:** `bun add eslint@10.17.0` succeeds with peer warnings, then `bun run lint` crashes or silently mis-lints because eslint-plugin-react 7.37.5 / eslint-plugin-import 2.32.0 / eslint-plugin-jsx-a11y 6.10.2 only declare support through ESLint 9.
**How to avoid:** Follow D-04: no install; record blocker and keep 9.39.4. Same for TypeScript 7.
**Warning signs:** peer warnings in `bun install` output; `context.getFilename is not a function`-style plugin crashes `[ASSUMED]` (typical removed-API errors under ESLint 10).

### Pitfall 2: Splitting vitest 5 and jest-dom 8
See jest-dom section: a green `tsc` is impossible in the intermediate commit. Commit them together.

### Pitfall 3: Forgetting `onUnhandledRequest` rename
`listen({ onUnhandledRequest: 'warn' })` under MSW 3 is a TypeScript error and silently loses the warn-on-unhandled behavior if ever cast. Rename to `onUnhandledFrame`.

### Pitfall 4: Safe-Chain / Aikido vs. young packages
Three targets are not installable yet (age table). A `bun add` failing or resolving older is expected. Never use `--safe-chain-skip-minimum-package-age` or bypass flags.

### Pitfall 5: Vercel installs with its own Bun
The `packageManager` field and CI pin do not control Vercel's install Bun. Verify the Vercel preview build after the bun commit (see bun section).

### Pitfall 6: CI Node vs. engines
vitest 5 (`^22.12`), msw 3 (`>=22.12`), jest-dom 8 (`>=22`) require Node >= 22.12. The default `ubuntu-latest` Node (22.23.5 as of runner image 20261129) is enough today, but an image change that drops to Node 20 would break CI with no repo change. Consider declaring the CI Node explicitly (owner-approved action pin) or asserting `node --version` in CI.

### Pitfall 7: react-table v9 render subscription
The default `useTable` selector subscribes to all state, and builder-method reads inside compiler-memoized children can go stale. Keep all reads in `DataTable` (as now) and pass selected values to children.

### Pitfall 8: Next type check vs TypeScript major
`next build` runs its own type check using the installed `typescript`. TS 7 (native tsgo, no old JS compiler API) is a second reason not to land it here. `[ASSUMED]`: Next 16.5.1's behavior with TS 7 was not tested.

## Code Examples

### data-table.tsx core (v9), illustrative; verify with `tsc` against installed d.ts

```tsx
// Source: @tanstack/react-table@9.3.1 skills/migrate-v8-to-v9/references/adapter-migration.md
import {
  columnFilteringFeature, createFilteredRowModel, createPaginatedRowModel, createSortedRowModel,
  filterFn_includesString, rowPaginationFeature, rowSortingFeature,
  sortFn_alphanumeric, sortFn_text, tableFeatures, useTable,
} from "@tanstack/react-table";

// module scope: stable
export const features = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
});

const table = useTable({
  features,
  columns,
  data,
  state: { sorting, columnFilters },
  onSortingChange: setSorting,
  onColumnFiltersChange: setColumnFilters,
  initialState: { pagination: { pageSize } },
});
// ... table.state.pagination.pageIndex replaces table.getState().pagination.pageIndex
```
(Exact slot names/order for pagination vs sorting prerequisites: confirm in `table-features/references/{sorting,column-filtering,pagination}.md` from the tarball; the `features` object and column types must be shared by `data-table.tsx` and `columns.tsx`.)

### MSW 3 setup

```ts
// src/__tests__/setup.ts
beforeAll(() => server.listen({ onUnhandledFrame: 'warn' }));
```

### CI pin

```yaml
- name: Set up Bun
  uses: oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0 (unchanged)
  with:
    bun-version: 1.4.5
```

### engines

```json
"engines": { "node": "26.x" }
```

## eslint 10 and TypeScript 7 blockers (DEPS-13 / DEPS-14), exact data

`eslint-config-next@16.5.1` (latest; `canary` 16.6.0-canary.17 has the same ranges) `[VERIFIED: registry 2026-12-13]`:

- peerDependencies: `eslint ">=9.0.0"`, `typescript ">=4.8.4 <6.1.0"`
- dependencies: `@next/eslint-plugin-next 16.5.1`, `eslint-plugin-react ^7.37.0`, `eslint-plugin-react-hooks ^7.1.0`, `eslint-plugin-import ^2.32.0`, `eslint-plugin-jsx-a11y ^6.10.0`, `typescript-eslint ^8.56.0`, `eslint-import-resolver-node ^0.3.6`, `eslint-import-resolver-typescript ^3.5.2`, `globals 16.4.0`
- `@next/eslint-plugin-next@16.5.1`: no eslint peer; deps `fast-glob 3.3.1`

Latest plugin peers (installed = latest unless noted):

| Plugin | Latest (installed) | `eslint` peer | Allows 10.17.0? |
|---|---|---|---|
| eslint-plugin-react | 7.37.5 (2025-04-03; `next` tag is a 2018 rc, irrelevant) | `^3 \|\| ... \|\| ^8 \|\| ^9.7` | **No** |
| eslint-plugin-import | 2.32.0 (2025-06-20) | `^2 \|\| ... \|\| ^8 \|\| ^9` | **No** |
| eslint-plugin-jsx-a11y | 6.10.2 (2024-10-26) | `^3 \|\| ... \|\| ^8 \|\| ^9` | **No** |
| eslint-plugin-react-hooks | 7.1.1 (installed) | `... \|\| ^9.0.0 \|\| ^10.0.0` | Yes |
| typescript-eslint | 8.75.0 latest (installed 8.74.0) | `^8.57.0 \|\| ^9.0.0 \|\| ^10.0.0` | Yes |
| eslint-import-resolver-typescript | 4.4.6 latest (config pulls ^3.5.2) | `*` | n/a |

**ESLint 10.17.0 verdict:** Blocked by three plugins whose latest releases cap at ESLint 9 (eslint-plugin-react, eslint-plugin-import, eslint-plugin-jsx-a11y), all hard dependencies of `eslint-config-next`. The eslint-config-next peer (`>=9.0.0`) itself would allow it. ESLint 10 engines: `^20.19 || ^22.13 || >=24`.

**TypeScript 7.0.2 verdict:** Blocked by two peers, `eslint-config-next@16.5.1` (`typescript >=4.8.4 <6.1.0`) and `typescript-eslint@8.75.0` (`typescript >=4.8.4 <6.1.0`). TS 7.0.2 (published 2026-07-08, `latest` tag) ships as a native-binary package with `bin tsc` and no JS `main`. `[VERIFIED: registry]`

Action for the planner: revert `package.json` entries `eslint` -> `9.39.4` and `typescript` -> `^6.0.3`, write the exact data above in the SUMMARY, and add to STATE.md: "Re-check eslint 10 when eslint-plugin-react, eslint-plugin-import and eslint-plugin-jsx-a11y publish eslint-10-compatible peer ranges (or eslint-config-next drops/replaces them); re-check TypeScript 7 when eslint-config-next and typescript-eslint peer ranges exceed `<6.1.0`." Phase 48 (DEPS-17) or a later milestone owns the re-check.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest 4.1.12 now -> 5.1.2; happy-dom 21.0.4; Testing Library; MSW 2.15 -> 3.0.10 |
| Config file | `vitest.config.ts`, setup `src/__tests__/setup.ts` |
| Quick run command | `bunx vitest run src/__tests__/<file>.test.tsx` |
| Full suite command | `bun run test` (78 test files under `src/__tests__`) |
| Other gates | `bunx tsc --noEmit` (= `bun run typecheck`), `bun run lint`, `bun run build` (`next build`), `bun audit` |

### Phase Requirements -> Test Map
| Req | Behavior | Test Type | Automated Command | Exists? |
|---|---|---|---|---|
| DEPS-06 | App builds/renders on batch | build + suite | `bun run build && bun run test` | yes |
| DEPS-06 | lucide icons resolve | tsc | `bunx tsc --noEmit` | yes |
| DEPS-07 | members table sort/filter/paginate | component | `bunx vitest run src/__tests__/components/data-table.test.tsx` | **no (Wave 0)** |
| DEPS-08 | suite passes on vitest 5 | full suite | `bun run test` | yes |
| DEPS-09 | Resend default 500 handler still blocks sends; handlers load | unit | `bunx vitest run src/__tests__/lib/email.test.ts` (plus full suite) | yes |
| DEPS-10 | jest-dom matchers typed and working | tsc + suite | `bunx tsc --noEmit && bun run test` | yes |
| DEPS-11 | happy-dom 21.0.4 resolved | check | `bun pm ls \| grep happy-dom` | yes |
| DEPS-12 | types vs runtime | tsc + build + preview | `bunx tsc --noEmit && bun run build`; preview Node check | partly manual |
| DEPS-13/14 | blocker recorded, versions kept | check | `bun pm ls \| grep -E "eslint@\|typescript@"` | n/a |
| DEPS-15 | removed packages absent, dotenv declared | check | `grep -nE "motion\|date-fns\|zod-form-adapter" package.json` (expect none) and `grep dotenv package.json` | n/a |

### Sampling Rate
- **Per task commit:** `bunx tsc --noEmit` + `bun run lint` + targeted vitest file
- **Per wave/step merge (D-07 every step):** `bunx tsc --noEmit`, `bun run lint`, `bun run test`, `bun run build`, `bun install --frozen-lockfile` (proves lockfile in sync)
- **Phase gate:** all of the above on the final commit, plus `bun audit` after, plus the Vercel preview build green (also exercises Vercel's own Bun and Node 26)

### Wave 0 Gaps
- [ ] `src/__tests__/components/data-table.test.tsx` — covers DEPS-07 (sort toggle, filter input, pagination, empty state). Write it against v8 first (green), then migrate to v9 (still green). Needs rows > `pageSize` for the pagination case.
- [ ] Manual UAT (human): members table on a preview (sort, filter, paginate, actions menu); human-UAT per memory notes that Claude-in-Chrome cannot render true 375px.

Note: `package.json` is currently dirty in the working tree (owner's target manifest). Plan 1 must stage the exact edited manifest; never `git checkout` it.

## Security Domain

Supply-chain risk is this phase's main threat surface.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---|---|---|
| V14 Config / dependencies (ASVS 5.0 V13 dependency mgmt) | yes | exact pins, lockfile review, `bun audit` before/after |
| V5 Input Validation | no change | zod unchanged |
| V2/V3/V4 | no change, but better-auth 1.7.30 is a patch bump | smoke Google + email sign-in on preview |
| V6 Cryptography | no | — |

### Known Threat Patterns
| Pattern | STRIDE | Mitigation |
|---|---|---|
| Malicious new release (compromised maintainer) | Tampering | 48h min age (Aikido/Safe-Chain); never bypass; re-check ages at execution time |
| Slopsquatted / new transitive package from a major bump | Spoofing | lockfile diff review (`bun pm diff` / `git diff bun.lock`), list added packages in each SUMMARY |
| Lifecycle-script abuse | Elevation | `postinstall` is only `prisma generate`; run `bun pm untrusted` after each major; do not add `trustedDependencies` without owner approval |
| Lockfile drift between local, CI and Vercel | Tampering | `bun install --frozen-lockfile` locally per step; CI already uses it; Vercel preview for the bun bump |
| Vulnerable pinned residual | — | `effect 3.20.0` high advisory GHSA-7589-6fvf-x4pw via `@prisma/config` stays an accepted DEP-08 residual (STATE 42-03). `bun audit` baseline 2026-12-13 (bun 1.3.14): **1 vulnerability (1 high): effect <=3.22.0 via prisma > @prisma/config**. Expected after-state: unchanged. happy-dom and vitest carry-forwards are already closed |
| Unverified package provenance | Spoofing | the prisma CLI provenance re-check note (42-03) is not triggered here (no Prisma bump) |
| Hidden advisory regression from dedupe | — | do not run `bun update`/`bun audit fix` blindly (bun 1.4 updates transitive deps too) |

Run `bun audit` first thing (baseline, record in 46-01 SUMMARY) and last thing (record the after-state); any new high/critical in the after-state blocks the phase gate unless the owner accepts it.

## State of the Art

| Old | Current | Impact |
|---|---|---|
| `useReactTable` + `get*RowModel()` | `useTable` + `tableFeatures` + `create*RowModel()` slots | explicit features, tree-shaking |
| msw `onUnhandledRequest` | `onUnhandledFrame` | listen option rename in setup.ts |
| jest-dom 6 vitest types `Assertion<T>` | `Assertion<R, T>` | vitest 5 typing |
| vitest `clearMocks: false` | default `true` | per-test call history cleared |

**Deprecated/outdated:** `@tanstack/react-table/legacy` (`useLegacyTable`), `@vitest/runner`/`@vitest/ws-client` direct use, `vitest/coverage` etc. entrypoints.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|---|---|---|
| A1 | slopcheck was not run; new transitive packages are legitimate | Package Legitimacy Audit | planner gates via lockfile-diff review |
| A2 | setup-bun v2.2.0 can install bun 1.4.5 | bun | first CI run fails; fallback bump the action (needs age/provenance check) |
| A3 | No test depends on cross-test mock call accumulation (vitest 5 `clearMocks` default) | vitest | some tests fail; fix tests |
| A4 | radix-ui 1.8.x minor has no behavior break for the used primitives | lucide/radix | run Radix tests + build |
| A5 | ESLint 10 plugin crash mode; Next 16.5.1 vs TS 7 | blockers / pitfalls | none for the decision (peer ranges alone block per D-04) |
| A6 | vitest 5 + jest-dom 6.10 produces a tsc error | jest-dom | if it does not error, the commits could be split; coupling is still safe |
| A7 | Bun 1.4 blog was only half read; no other lockfile/behavior breaks | bun | surprise lockfile diff |
| A8 | The Vercel project's current Node setting is unknown | DEPS-12 | determines whether the dashboard change is needed |

## Open Questions

1. **Vercel project Node setting currently?**
   - Known: Vercel offers 26.x; `engines.node` overrides the dashboard. The repo has no `engines` field.
   - Unclear: whether the dashboard is already on 24.x or 26.x.
   - Recommendation: add `engines.node: "26.x"` in Plan 6, confirm via a preview deployment log, ask the owner before touching the dashboard.
2. **CI Node pinning:** Keep runner default (22.23.5) or add a `setup-node` 26 pin? Recommendation: leave unchanged this phase, record the Node 22 vs 26 gap in the SUMMARY.
3. **dotenv placement:** devDependencies `^17.4.2` (recommended). Move to `dependencies` only if the owner wants Vercel production installs to resolve it without devDeps.
4. **Young packages timing:** execute Plan 1 now with the three at older versions, or wait until 2026-12-15 12:00Z and install the targets directly? Recommendation: Plan 8 catch-up after the gate clears, so every plan stays executable now.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| bun | all steps | yes | 1.3.14 (needs 1.4.5) | install via `bun upgrade` |
| node | tooling | yes | 26.15.0 | — |
| gh | PR | yes | present | — |
| oven-sh/setup-bun | CI | yes | v2.2.0 (pinned SHA) | — |
| Vercel CLI project access | DEPS-12 check | no (memory: CLI shows no projects) | — | deployment URL via `gh api` + `--scope hudson-dev`; owner confirms dashboard |
| slopcheck | legitimacy gate | not run | — | lockfile-diff review |

**Missing dependencies with no fallback:** none.

## Project Constraints (from CLAUDE.md)

- bun only; Aikido 48h minimum age is never bypassed; pins noted in memory: kysely 0.28.17 (no longer pinned after 42-09) and eslint 9.39.4 (eslint pin stays, now justified by the peer blocker).
- Commit trailer: end commit messages with the `[hudsor01]` / `Claude-Session:` attribution lines given by the session reminder.
- `CLAUDE.md` is untracked/gitignored: local edits only, never committed. Update its Tech Stack lines locally if versions change (e.g., TanStack table v9 note).
- `package.json` + `bun.lock` always committed together (`--frozen-lockfile` in CI).
- No `.env.example` (do not add one). Env var names live in CLAUDE.md and `src/lib/env.ts`; dotenv change adds no env vars.
- Tests: Vitest + happy-dom + Testing Library + MSW; Prisma mocked; keep the default Resend 500 MSW handler.
- Forms use `@tanstack/react-form` + zod (zod-form-adapter removal is consistent with this).
- Data tables use `@tanstack/react-table` with `src/components/dashboard/data-table.tsx`; column definitions stay in colocated `columns.tsx`.
- Never remove shadcn components; no raw Tailwind colors/gradients (not touched by this phase; `no-gradients.test.ts` runs in the suite).
- Do not change Tailscale on this Mac; not relevant to this phase.

## Sources

### Primary (HIGH)
- registry.npmjs.org package documents and tarballs read in this session: `@tanstack/react-table@9.3.1` and `@tanstack/table-core@9.3.1` (shipped `skills/` migration docs), `msw@3.0.10` (exports + d.ts), `@testing-library/jest-dom@8.0.0` (types), `lucide-react@1.91.0` (d.ts), peerDependencies of vitest 5.1.2, msw, jest-dom, eslint 10.17.0, eslint-config-next 16.5.1 and canary, typescript-eslint 8.75.0, eslint-plugin-react/-import/-jsx-a11y/-react-hooks, next 16.5.1, radix-ui, better-auth
- vercel.com/docs/functions/runtimes/node-js/node-js-versions (Node 26.x default; engines override)
- vercel.com/docs/package-managers (Bun 1 in container; `installCommand` pin)
- vitest.dev/guide/migration.html (v5 breaking changes)
- github.com/facebook/react release v19.3.0; github.com/oven-sh/bun releases (1.4.5 date); github.com/actions/runner-images (Ubuntu 24.04 Node 22.23.5); github.com/oven-sh/setup-bun releases (v2.2.0)
- Local: `bun audit` (read-only), `bun pm ls`, node_modules versions, repo source

### Secondary (MEDIUM)
- bun.com/blog/bun-v1.4 (first 100k of 220k chars read), github.com/testing-library/jest-dom release v8.0.0 (summarized by fetch tool)

### Tertiary (LOW)
- mswjs.io 2.x->3.x migration page: its claim that `http`/`HttpResponse` leave the root export is contradicted by the published tarball; tarball used. Its `onUnhandledFrame` rename is confirmed by the tarball.

## Metadata

**Confidence breakdown:**
- Standard stack / blockers: HIGH (registry peer data, ages direct from registry)
- Architecture (react-table v9 mapping): MEDIUM-HIGH (official shipped docs; final code must be validated by tsc; code sample is illustrative)
- Pitfalls: MEDIUM (some runtime-behavior items are `[ASSUMED]`)

**Research date:** 2026-12-13
**Valid until:** 2026-12-20 (ages and "latest" tags move fast; re-run age checks at execution)
