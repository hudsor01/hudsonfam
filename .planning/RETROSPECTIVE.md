# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v5.0 — Site Consolidation & Navigation Redesign

**Shipped:** 2026-06-03
**Phases:** 5 (32-36) | **Plans:** 11 | **Sessions:** 1 (long)

### What Was Built
- Pruned Blog + Family Updates end-to-end (routes, MDX, `BlogPost`/`FamilyUpdate` models + DROP-TABLE migration, dashboard CRUD, redirects) + a permanent prune-guard regression test.
- Recipes-first homepage (Hero + cmdk search + featured cards + live Photos/Events).
- Fixed the broken R2 photo pipeline — two root-cause bugs (album-less auth-gate via D-01 data fix; `R2_ENDPOINT` bucket-suffix normalization in `getR2Client`).
- Rebuilt navbar/footer to the surviving IA (Home · Recipes · Photos · Events · In Memory) with active-route, `aria-current`, shared `isNavActive` helper, and an accessible mobile drawer.
- Clean quality gate: lint 0, 233 tests, build 1036 pages exit 0, 8-page console sweep.

### What Worked
- The per-phase **research → plan → plan-check → execute → code-review → fix → verify** loop caught a real defect in *every* phase: R2 endpoint prefix-collision (34), nav active-route prefix-sibling bug (35), prune-guard assertion defect that silently dropped its failure message (36). The code-review-then-fix gate paid for itself each time.
- Console-error sweep via Claude-in-Chrome with **capture verification first** (inject a known `console.error`, confirm it's caught) before trusting "0 errors."
- Programmatic round-trip verification (processImage → R2 → GetObject) proved the photo fix without a dashboard login.

### What Was Inefficient
- **Reported phases "done/verified" against local dev while production sat 111 commits behind for the entire milestone.** The user caught a stale navbar on the live site and (correctly) said the milestone wasn't done. "Passes locally" was conflated with "shipped." Nothing was ever live until a single 111-commit push at the very end.
- Repeatedly fought the browser-automation 375px viewport limit (renders ~2056px regardless of resize) — should have recognized it immediately and routed 375px to human-UAT from the first UI phase instead of rediscovering it in 35 and 36.
- Worktree isolation broke live-DB/R2 verification scripts (`.env.local` is gitignored → absent in worktrees); had to switch to sequential-on-main mid-execution.

### Patterns Established
- Prune-guard regression test: pure Node `fs` (not `grep` subprocess — exit-code-2 masquerades as pass), boundary-match path identifiers, **exclude `src/__tests__/`** (negative assertions self-match).
- Active-route detection: client leaf with `usePathname()` + shared `isNavActive(pathname, href)` (exact-root, `===` or `startsWith(href + "/")` to avoid prefix-sibling false positives), wrapped in `<Suspense>` under `cacheComponents`.
- Defensive env-var guard at the boundary (`getR2Client` normalizes `R2_ENDPOINT`) so an operator typo can't reintroduce the bug.

### Key Lessons
1. **"Verified" must mean the surface the user sees.** Local/branch verification is not production verification — say which one explicitly, and ship to production incrementally rather than batching an entire milestone into one unverified push at the end.
2. **Know tool limits up front.** Browser automation can't force a true 375px viewport; worktrees lack gitignored env files. Pick execution mode and verification strategy accordingly, before starting.
3. **The per-phase code-review→fix gate is worth its cost** — it surfaced a genuine bug in every single phase, including in the quality-gate phase's own new test.

### Cost Observations
- Model mix: Opus (orchestration + planning), Sonnet (researchers, executors, plan-checkers, code reviewers/fixers, verifiers). No Haiku.
- Sessions: 1 long session covering plan + execute for phases 34-36, then milestone close.
- Notable: code-review + fix subagents added cost but caught real defects every phase — net positive.

---

## Milestone: v7.0 — Security & Dependency Hardening

**Shipped:** 2026-12-29
**Phases:** 10 (41-50) | **Plans:** 133

### What Was Built
- **Access locked down:** invite-only signup enforced on the server, Better Auth admin endpoints blocked, Memorial and Featured owner-only, and bans or role changes end sessions at once.
- **Uploads that work from a phone:** HEIC conversion and resize in the browser, file-type and size validation, rate limits, and atomic upload and delete.
- **Safer responses:** security headers with a Report-Only CSP, private caching for unpublished photos, published-only public queries, and environment checks at startup.
- **Account lifecycle:** email verification, password reset and emailed invites through Resend; owner promotion requires a verified email.
- **Data integrity:** foreign keys and enums, a 30-day Trash with daily purge and R2 orphan sweep, and album locking verified on real Postgres.
- **Quality gates:** lint, typecheck, tests, build and `bun audit` required on main, plus a daily production hydration check and reviewed AI alt text.

### What Worked
- Shipping phase by phase through 19 PRs, so production was never far behind main (the v5.0 lesson).
- Running the old lock order as a control in the Phase 50 deadlock test: the old order deadlocked and the new one did not, which proved the fix.
- Making policies executable. The overrides test caught the `mysql2` change and forced an explicit owner decision.

### What Was Inefficient
- The daily audit failed on main from 2026-12-22 to 2026-12-29 before anyone acted on it, while the required check would have blocked every merge.
- STATE.md kept listing fixed bugs as open, and v6.0 stayed "In Progress" in the roadmap until this close.

### Key Lessons
1. Check scheduled workflow results on main before starting work, not only PR checks.
2. Run `bun audit` against a scratch lockfile before recommending an upgrade. Prisma 8.0.1 cleared one advisory and added 21.
3. Give every temporary pin a test that fails when it is no longer needed.

---

## Milestone: v8.0 — Family Stories

**Shipped:** 2026-12-31
**Phases:** 5 (51-55) | **Plans:** 5

### What Was Built
- **In Memory:** the page shows all the photos the owner adds, with the portrait first, and the memories relatives share. It and the family tree link to each other.
- **Photo stories:** a photo can say what it shows, when, where and who is in it. People link to their family tree entry, and the entry shows their photos.
- **Sharing without an account:** anyone can send photos or a memory from `/share`. Nothing is public until the owner approves it, and junk is limited without an outside service.
- **Relatives can be invited:** they get their own simple pages, and their photos wait for the owner's approval.
- **Home page:** the newest photos and memories, with direct links to the family tree and the In Memory page.
- **Easier to read and share:** link previews on every public page, darker small text, recipes that open by chapter on a phone, numbered recipe steps, and 19 photo descriptions reviewed by the owner.

### What Worked
- One plan and one pull request per phase, each live before the next one started.
- Walking each path in a browser on a local copy, at phone size. It found what tests missed: a pop-up over the next button, a page wider than the screen, lost keyboard focus.
- Asking for a separate go before each production database change.

### What Was Inefficient
- The photo crop in #66 cut faces off an album cover, because it was only checked on test photos. #67 fixed it after checking all 18 live photos.
- Small contrast problems came out one at a time over #67, #68 and #69. One search for every use of the faint label would have found them together.
- `ws` needed two security updates in two days.

### Key Lessons
1. Check a change to how photos look against the real photos before it goes live.
2. When one use of a shared style fails a check, look at all of its uses in the same pull request.
3. Look at the scheduled results on main before starting work (again: the audit had failed that morning).

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Sessions | Phases | Key Change |
|-----------|----------|--------|------------|
| v4.0 | — | 3 (29-31) | Cloud re-platform; GSD milestone tooling |
| v5.0 | 1 | 5 (32-36) | Per-phase code-review→fix gate; live-prod verification gap surfaced |
| v7.0 | — | 10 (41-50) | One PR or more per phase; required CI, build and audit checks |
| v8.0 | — | 5 (51-55) | One plan and one PR per phase, walked in a browser on a local copy |

### Cumulative Quality

| Milestone | Tests | Build | Zero-Dep Additions |
|-----------|-------|-------|-------------------|
| v4.0 | 245 | green | aged-pinned only |
| v5.0 | 233 | 1036 pages, exit 0 | 0 new packages |
| v7.0 | 2343 | green | see v7.0-ROADMAP.md |
| v8.0 | 2681 | green | 0 new packages |

*(v5.0 test count is lower than v4.0 because pruning Blog/Family removed their test suites.)*

### Top Lessons (Verified Across Milestones)

1. Verify against the surface that matters (production), not just local — and ship incrementally.
2. Aged-pin dependencies; zero new packages unless forced (Aikido min-age policy).
3. A code-review-then-fix gate per phase catches defects automated tests miss.
