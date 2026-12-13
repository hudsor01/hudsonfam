# Phase 46: Remaining Dependency Targets - Context

**Gathered:** 2026-12-13
**Status:** Ready for planning

<domain>
## Phase Boundary

Land every remaining changed entry in the owner's `package.json` (the target manifest, uncommitted at phase start) together with a matching `bun.lock`, one major at a time, with the app building and the full suite green after each step. Covers DEPS-06..DEPS-15. No feature work.

</domain>

<decisions>
## Implementation Decisions

### Source of truth for versions
- **D-01:** The owner's `package.json` (working tree at phase start, 2026-12-13) is the target. Where it is newer than REQUIREMENTS.md (msw 3.0.10, eslint 10.17.0, lucide-react 1.91.0, radix-ui 1.8.4, @types/node 26.6.12, react-resizable-panels 4.27.3, react-day-picker 10.0.3, better-auth 1.7.30, next / eslint-config-next 16.5.1, @aws-sdk/client-s3 3.1189.0, postcss 8.5.35), package.json wins and DEPS-06..14 in REQUIREMENTS.md are updated to match before planning ends.
- **D-02:** Every install respects Aikido's 48 h minimum package age (bun only, never bypassed). If a target version is younger than 48 h at execution time, use the newest version that is at least 48 h old and record it; re-check later.

### Unused packages
- **D-03:** Remove `motion` (unused; owner reaffirmed removal over the 15.0.2 upgrade now in package.json), `date-fns` and `@tanstack/zod-form-adapter` (both unused). Declare `dotenv` (imported by `prisma.config.ts` and `src/__tests__/setup.ts` but not declared).

### Conditional majors (unchanged from REQUIREMENTS)
- **D-04:** eslint 10 lands only if every plugin `eslint-config-next` pulls in supports it at execution time; TypeScript 7 lands only if `eslint-config-next` and `typescript-eslint` peer ranges allow it. Otherwise record the exact peer-range blocker, keep the current version for that entry in package.json (eslint 9.39.4, typescript 6.0.x), and add a re-check note to STATE.md.

### Runtimes
- **D-05:** bun moves to 1.4.5 in this phase: `packageManager`, the CI `setup-bun` pin (`.github/workflows/*.yml`), and the local install. Check the bun release is at least 48 h old.
- **D-06:** @types/node 26 lands with the deployed runtime on Node 26: confirm Vercel offers Node 26, then set it via `engines.node` in package.json (or the project setting). Any Vercel dashboard change happens only on the owner's explicit go. If Vercel does not offer 26, keep @types/node on the runtime's major and record a re-check note.

### Delivery
- **D-07:** One branch (`phase/46-remaining-dependency-targets`), one commit set per upgrade step, each committing `package.json` + `bun.lock` together plus its code/test migrations, with tsc, eslint, the full suite and `next build` green at every step. One PR to main at the end; merge only on the owner's go.
- **D-08:** Suggested step order (planner may refine): minor/patch batch + removals + dotenv (DEPS-06, DEPS-15) -> bun 1.4.5 -> @tanstack/react-table 9 (DEPS-07) -> vitest 5 + happy-dom (DEPS-08, DEPS-11) -> msw 3 (DEPS-09) -> jest-dom 8 (DEPS-10) -> @types/node 26 + runtime (DEPS-12) -> eslint 10 (DEPS-13) -> TypeScript 7 (DEPS-14).

### Claude's Discretion
- Exact plan split and ordering beyond D-08; migration approach per library (follow each library's official migration guide).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Targets and requirements
- `package.json` (working tree) — the target manifest (D-01)
- `.planning/REQUIREMENTS.md` §DEPS-06..DEPS-15 — requirement text (versions updated per D-01)
- `.planning/research/v7.0-package-json-targets.diff` — original milestone target diff (superseded where package.json is newer)
- `.planning/v7.0-AUDIT.md` — DEP-03/DEP-04/DEP-05 audit findings
- `.planning/STATE.md` — Key Decisions (v7.0) 42-03/42-05/42-09: pinned residuals (effect via @prisma/config), bun audit carry-forwards for happy-dom and vitest

### Code touched by the majors
- `src/components/dashboard/data-table.tsx`, `src/app/(dashboard)/dashboard/members/columns.tsx` — @tanstack/react-table usage (DEPS-07)
- `vitest.config.ts`, `src/__tests__/setup.ts` — vitest / jest-dom / happy-dom setup (DEPS-08, 10, 11)
- `src/__tests__/mocks/handlers.ts`, `src/__tests__/mocks/server.ts` — msw handlers (DEPS-09)
- `eslint.config.mjs` — eslint flat config with eslint-config-next (DEPS-13)
- `tsconfig.json` — TypeScript config (DEPS-14)
- `.github/workflows/*.yml` — CI bun pin and `bun install --frozen-lockfile` (D-05)
- `prisma.config.ts` — dotenv import (D-03)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- CI gate (`lint · typecheck · test`) is the required check on main; `--frozen-lockfile` means package.json and bun.lock must always move together.

### Established Patterns
- Phase 42 landed security deps the same way (package.json + bun.lock per commit, Aikido age gate, bun audit before/after); follow its summaries in `.planning/phases/42-*`.
- Tests mock Prisma (`src/__tests__/mocks/prisma.ts`) and Resend via MSW; msw 3 and vitest 5 migrations must keep the default Resend 500 handler (Phase 45 T-45-12).

### Integration Points
- `motion`, `date-fns`, `@tanstack/zod-form-adapter`: no imports in `src/` or scripts (verified 2026-12-13).
- `dotenv`: imported in `prisma.config.ts` and `src/__tests__/setup.ts`.

</code_context>

<specifics>
## Specific Ideas

- CLAUDE.md is now untracked (owner decision 2026-12-13, commit fa70e50); doc updates to it are local only and never part of a commit.

</specifics>

<deferred>
## Deferred Ideas

- Phase 45 code-review Info items IN-01..IN-09 (`45-REVIEW.md`) — later quick tasks.
- Phase 44 WR-02/WR-04/WR-05 quick fixes — later quick tasks.
- Resend API keys with Full access (outside this repo) — owner housekeeping.

</deferred>

---

*Phase: 46-remaining-dependency-targets*
*Context gathered: 2026-12-13*
