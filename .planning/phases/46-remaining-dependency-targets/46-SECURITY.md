---
phase: 46
slug: remaining-dependency-targets
status: verified
threats_open: 0
asvs_level: 1
block_on: high
created: 2026-12-14
audited_head: 4c9802b
---

# Phase 46 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Register: T-46-01..T-46-32 plus T-46-SC from the `<threat_model>` blocks in 46-01..46-09-PLAN.md. Every plan declares its own T-46-SC (supply chain) for its own packages, so it is registered once per plan as T-46-SC/01..T-46-SC/09. Total: 41 entries.
> Evidence comes from the implemented code, config and lockfile at 4c9802b. Process mitigations (owner go, pushes, Vercel) are checked against the SUMMARY records and cross-checked live where a read-only check exists (git ls-remote, gh api, registry metadata, bun audit, bun pm untrusted). Documentation alone was not accepted for code or config mitigations.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| npm registry -> local install | package tarballs and new transitive names enter through bun.lock | third-party code |
| GitHub release -> local toolchain | the bun binary that installs everything else | executable |
| bun.lock -> CI / Vercel install | a drifted lockfile changes what CI and production install | dependency graph |
| repo -> CI runner | setup-bun, setup-node and checkout actions run on every PR | third-party actions |
| owner target -> committed manifest | owner's package.json target must not be lost or silently changed | manifest intent |
| test process -> real network | setup.ts loads .env.local; MSW is the only guard against real sends | RESEND_API_KEY and others |
| server page -> client table | members page passes MemberRow objects to the shared DataTable | member PII, role actions |
| local repo -> GitHub remote -> Vercel preview | a push builds a preview with production env and the shared production DB | production data |
| branch -> main | production deploys on merge | whole phase |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation / Evidence | Status |
|-----------|----------|-----------|-------------|------------------------|--------|
| T-46-SC/01 | Tampering | ~25 bumped packages (46-01) | mitigate | 46-01-SUMMARY age table (every installed target >= 48h; lucide-react, react-resizable-panels, react-day-picker held). Only new name @radix-ui/utils 0.0.5: registry check at audit time shows a repository, attestations, GitHub OIDC publisher, no install scripts, published 2026-12-07 (more than 48h before 46-01). `bun pm untrusted` = 0 (re-run at audit) | closed |
| T-46-01 | Elevation of Privilege | lifecycle scripts in transitives | mitigate | No `trustedDependencies`, `overrides`, `resolutions` or `patchedDependencies` in package.json or bun.lock (grep, 0 hits); `bun pm untrusted` re-run at audit: 0 untrusted dependencies with scripts | closed |
| T-46-02 | Tampering | CI integrity / lockfile drift | mitigate | ci.yml:56-57 `bun install --frozen-lockfile` is the first step after toolchain setup; every manifest commit with a dependency change also carries bun.lock (ede8a1f, 4bc0c88, 9dedd41, e9e57be, 7d44682, b64bf52, 3ea9d08); bun.lock `workspaces[""]` matches package.json in every entry (0 mismatches, parsed at audit) | closed |
| T-46-03 | Repudiation | owner target manifest | mitigate | 46-TARGET-package.json committed in 62258a4, its only commit; sha256 at audit `f1d455db...4773b89`, the same as the 46-01 baseline | closed |
| T-46-04 | Information Disclosure | bun audit regression | mitigate | `bun audit` re-run at audit (bun 1.4.5): 1 high, effect@3.20.0 via prisma > @prisma/config (GHSA-7589-6fvf-x4pw), the same as the 46-01 baseline. No new high or critical findings | closed |
| T-46-05 | Spoofing | dotenv declaration | accept | AR-46-01. dotenv@17.4.2 was already in origin/main bun.lock (1 hit), so declaring it adds no package | closed |
| T-46-SC/02 | Tampering | bun 1.4.5 binary | mitigate | Owner go "yes" 2026-12-14T00:02:42Z (46-02-SUMMARY). Release bun-v1.4.5 published 2026-11-19T08:47:28Z by robobun (gh api), about 591h before install. Scratchpad zip `shasum -c SHASUMS256.txt`: OK. The zip sha256 also equals the GitHub asset digest (b5d6bc2e...). The extracted binary's sha256 equals /Users/richard/.bun/bin/bun | closed |
| T-46-06 | Tampering | CI setup-bun | mitigate | ci.yml:44 `oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0`. Not changed by the branch diff (only `bun-version` changed); tag v2.2.0 resolves to that commit (gh api) | closed |
| T-46-07 | Tampering | lockfile regeneration under 1.4.5 | mitigate | c4d32c4 touches package.json only. bun.lock was not changed by 1.4.5, so there is nothing for P-LOCK to review. Frozen install is green in CI config and in the recorded gate | closed |
| T-46-08 | Denial of Service | Vercel build with container Bun | mitigate | preview-46-06.log and preview-46-09.log (scratchpad): `bun install v1.3.14`, Node 26 via engines, `Build Completed`, `Deployment completed`. gh api commit status for 5f18118: Vercel `success` | closed |
| T-46-09 | Denial of Service | broken local toolchain | mitigate | 1.3.14 backup present (scratchpad bun-1.3.14/bun, 63 MB); local `bun --version` = 1.4.5 and works | closed |
| T-46-SC/03 | Tampering | @tanstack/react-table 9.3.1, table-core | mitigate | Owner legitimacy go "yes" 2026-12-14T00:12:08Z. Registry: 9.3.1 published 2026-10-12, attestations, GitHub OIDC publisher, no install scripts. P-LOCK: no new names (react-store already locked). Lock resolves react-table and table-core to 9.3.1 | closed |
| T-46-10 | Tampering | test-harness weakening | mitigate | `git diff 3cdf748 4bc0c88 -- src/__tests__/components/data-table.test.tsx`: 0 lines, so the test was byte-unchanged across the migration. Later review fixes (ecac65d, dc1e944) only add cases or switch to role queries; they remove no assertion | closed |
| T-46-11 | Elevation of Privilege | members actions column | mitigate | columns.tsx:137-150 actions column with `enableSorting: false` (the diff changes only the type). updateUserRole, banUser and unbanUser call `requireRole(["owner"])` (dashboard-actions.ts:40,66,93); members page.tsx:13 `requireRole(["owner"])`. Both are unchanged vs origin/main. Owner preview UAT "approved" 2026-12-14T01:33:36Z | closed |
| T-46-12 | Tampering | CI integrity (46-03) | mitigate | 4bc0c88 contains package.json + bun.lock; ci.yml frozen install | closed |
| T-46-SC/04 | Tampering | vitest 5.1.2, jest-dom 8.0.0 | mitigate | Registry: vitest 5.1.2 published 2026-11-25, attestations, OIDC, no install scripts. 46-04-SUMMARY P-LOCK: no new names; `bun pm untrusted` 0 | closed |
| T-46-13 | Tampering | test-harness weakening | mitigate | The branch diff over src/ and vitest.config.* adds no `.skip(`, `.todo(`, `.only(`, `skipIf` or `clearMocks` (grep, 0 hits). The only removed `expect(` is the bun floor [1,3,14] -> [1,4,5], which tightens the check. vitest.config.mts has no clearMocks. Test count rose 1347 -> 1364 across the summaries and never dropped. Guard tests re-run at audit: 3 files, 22/22 pass | closed |
| T-46-14 | Information Disclosure | real Resend sends from tests | mitigate | src/__tests__/mocks/handlers.ts: 0 diff lines vs origin/main. Resend default 500 handler at handlers.ts:15-20. 9dedd41 does not touch setup.ts | closed |
| T-46-15 | Tampering | CI integrity (46-04) | mitigate | 9dedd41 contains package.json + bun.lock. CI Node was the runner default when planned. It is now pinned to 26.x (ci.yml:50-53, from WR-01) | closed |
| T-46-SC/05 | Tampering | msw 3.0.10 + new names | mitigate | Registry: msw 3.0.10 published 2026-12-08 (more than 48h before 46-05), attestations, OIDC. New names @msw/url 0.1.3 (2026-11-14, attestations, OIDC) and get-east-asian-width 1.7.0 (2026-09-17, repository present, no attestations, matching its history). No install scripts on any of them; `bun pm untrusted` 0 | closed |
| T-46-16 | Information Disclosure | Resend default 500 handler | mitigate | msw-harness.test.ts:11-19 pins the 500 and `name: "unmocked_in_tests"`; handlers.ts unchanged; test passes (re-run at audit) | closed |
| T-46-17 | Tampering | unhandled-request warning | mitigate | setup.ts:29 `server.listen({ onUnhandledFrame: 'warn' })`, no `bypass` anywhere in setup.ts. msw-harness.test.ts:21-26 asserts the warning names the URL. See UF-03 for the pass-through residual | closed |
| T-46-18 | Tampering | CI integrity (46-05) | mitigate | e9e57be contains package.json + bun.lock + src/__tests__/setup.ts | closed |
| T-46-SC/06 | Tampering | @types/node 26.6.12 / undici-types | mitigate | 46-06-SUMMARY P-LOCK: versions changed only, no names added; undici-types 8.9.0 published 2026-07-24, attestations, no scripts; `bun pm untrusted` 0 | closed |
| T-46-19 | Tampering | branch push | mitigate | Owner go recorded per push (00:29:32Z for 46-06, 15:38:25Z for 46-09). `git ls-remote` at audit: main = 503a5749... (the same as the pre-push SHA recorded in both summaries); remote branch = 5f18118 (the 46-09 pushed head). No force push was recorded | closed |
| T-46-20 | Elevation of Privilege | Vercel project settings | mitigate | Process only. 46-06 and 46-09 summaries record read-only `vercel inspect` and gh GETs only. Both preview logs at audit still show Project Settings "24.x", so Claude did not change the setting | closed |
| T-46-21 | Tampering | preview UAT on shared production DB | mitigate | Process only. 46-06-SUMMARY Task 4: the owner did sort, filter, paging and opened and closed the actions menu; no role or ban change is recorded | closed |
| T-46-22 | Denial of Service | types vs runtime drift | mitigate | package.json `engines.node: "26.x"`; package-hygiene.test.ts:83-107 checks the engines value, @types/node major parity, and that a SHA-pinned setup-node's `node-version` equals engines.node | closed |
| T-46-SC/07 | Tampering | eslint 10 / typescript 7 | mitigate | Blocked path: neither was installed (package.json eslint 9.39.4, typescript ^6.0.3); 9d07c2e touches only STATE.md; no overrides or resolutions | closed |
| T-46-23 | Tampering | lint gate integrity | mitigate | ESLint 10 not landed. `eslint.config.*`: 0 diff lines vs origin/main, so rule sets and ignores are unchanged | closed |
| T-46-24 | Repudiation | blocker record | mitigate | STATE.md:70-71 re-check rows with exact peer ranges and check date; 46-07-SUMMARY peer table with timestamp 2026-12-14T01:35:40Z | closed |
| T-46-25 | Tampering | CI integrity (46-07) | mitigate | No manifest change (9d07c2e = STATE.md only) | closed |
| T-46-SC/08 | Tampering | lucide-react 1.91.0, react-resizable-panels 4.27.3, react-day-picker 10.0.3 | mitigate (partial deviation, accepted) | lucide-react (56.6h) and react-resizable-panels (50.5h) cleared the 48h gate; registry publish times were re-verified at audit. react-day-picker 10.0.3 was installed at 27.6h through a one-time owner-approved Safe-Chain bypass, which contradicts the declared mitigation "Safe-Chain never bypassed (I-3)". Covered by AR-46-03. Compensating controls were re-verified at audit: same GitHub OIDC `oidcConfigId` as 10.0.2, attestations present, no install scripts, dependency names unchanged, `latest` tag, not deprecated or unpublished, lock integrity prefix `sha512-FIKiz+fa1xZfx` equals the registry's. `bun pm untrusted` 0 | closed (AR-46-03) |
| T-46-26 | Repudiation | held packages | mitigate | STATE.md:72 hold row, marked RESOLVED with commit and approval; STATE.md:120-121 decisions; 46-08-SUMMARY decision table with clear times | closed |
| T-46-27 | Tampering | CI integrity (46-08) | mitigate | b64bf52 and 3ea9d08 each contain package.json + bun.lock | closed |
| T-46-SC/09 | Tampering | whole dependency graph | mitigate | `bun audit` and `bun pm untrusted` re-run at audit (see T-46-04 and T-46-01): no new high or critical findings; 0 untrusted | closed |
| T-46-28 | Repudiation | target manifest fidelity | mitigate | P-DIFF reproduced at audit: exactly 7 differences (engines, motion, date-fns, zod-form-adapter, dotenv, eslint, typescript), each mapped to D-03, D-04 or D-06 in 46-09-SUMMARY | closed |
| T-46-29 | Elevation of Privilege | merge to production | mitigate | `gh pr list --head phase/46-... --state all`: 0; origin/main unchanged at 503a5749 | closed |
| T-46-32 | Tampering | final push / preview on shared production data | mitigate | Separate owner go "yes" 2026-12-14T15:38:25Z covering 5f18118 only. Remote branch head = 5f18118 (ls-remote); local is ahead by the docs-only commit 4c9802b, which was not pushed | closed |
| T-46-30 | Tampering | CI integrity (final head) | mitigate | ci.yml runs on `pull_request` to main with frozen install first; the full gate on 6dbe11b is recorded in 46-09-SUMMARY. CI itself runs when the owner opens the PR | closed |
| T-46-31 | Information Disclosure | effect residual GHSA-7589-6fvf-x4pw | accept | AR-46-02. STATE.md:100 records the DEP-08 residual; lock has effect@3.20.0 pinned by @prisma/config 7.10.1 | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-46-01 | T-46-05 | dotenv 17.4.2 was already resolved (via c12) and imported by prisma.config.ts and src/__tests__/setup.ts; declaring it adds no new package | owner (plan-time threat model, 46-01) | 2026-12-13 |
| AR-46-02 | T-46-31 | effect@3.20.0 (ReDoS, high) is pinned exactly by @prisma/config 7.10.1 and runs only in Prisma CLI/config, not in request paths. Accepted DEP-08 residual (STATE 42-03), owned by DEPS-17; re-check when Prisma ships a fix | owner (plan-time threat model 46-09; DEP-08) | 2026-12-14 |
| AR-46-03 | T-46-SC/08 | react-day-picker@10.0.3 was installed at about 27.6h, inside Aikido Safe-Chain's 48h minimum age, through a single-invocation `--safe-chain-skip-minimum-package-age` flag. No env var or config change was made, and the bypass covers this package@version only. Residual: a malicious release that gets flagged or unpublished within its first 48h would not have been caught by the gate. Compensating controls were verified at audit: same OIDC trusted publisher as 10.0.2, provenance, no install scripts, no new dependency names, integrity matches the registry, lockfile diff limited to this package. The age window closes 2026-12-15T11:48:41Z. **Pre-merge condition:** after that time, re-check that 10.0.3 is not deprecated or unpublished and has no malware advisory (registry and Aikido) before the PR merges to main | owner ("yes", 2026-12-14T15:26:21Z, recorded verbatim in 46-08-SUMMARY and STATE.md:121) | 2026-12-14 |

*Accepted risks do not resurface in future audit runs.*

---

## Open Threats

None.

---

## Unregistered Flags

No 46-*-SUMMARY.md lists a threat flag (46-03-SUMMARY: "## Threat Flags: None"). The auditor found the following during verification:

| Flag | Severity | Description | Disposition |
|------|----------|-------------|-------------|
| UF-01 | WARNING (mitigated) | New third-party CI action `actions/setup-node` added by review fix WR-01 (e88b837), after the plans were written, so no T-46 entry covers it | Pinned by full SHA `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0`; gh api confirms tag v7.2.0 -> that commit (lightweight tag). Workflow `permissions: contents: read`. package-hygiene.test.ts:103 fails if the pin stops being a 40-hex SHA. No further action |
| UF-02 | WARNING (owner action) | Process finding: during 46-08 a diagnostic command printed the AIKIDO_API_KEY value into the local session tool output | Not committed. Checks: `git grep AIKIDO_API_KEY HEAD`: 0 files; branch diff vs origin/main (bun.lock excluded) has no key-shaped strings (aik_, re_, sk_, AKIA, ghp_, github_pat_, xox, PEM, KEY=/SECRET=/TOKEN= patterns: 0); the 15 long base64-like tokens are git SHAs, sha256/sha512 checksums or paths; no commit message mentions the key; no scratchpad file contains the key name. **Owner must rotate the Aikido key**; rotation is not verifiable from the repo |
| UF-03 | INFO (pre-existing) | With `onUnhandledFrame: 'warn'`, unmocked requests still pass through to the real network while setup.ts has .env.local credentials loaded. Only Resend `POST /emails` is hard-blocked (46-REVIEW IN-03, skipped) | Same behaviour as msw 2 `onUnhandledRequest: 'warn'` on origin/main, so not new in this phase. Candidate for a deliberate harness change (catch-all handler) in a later phase |

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-14 | 41 | 41 (incl. 3 via accepted risk) | 0 | gsd-security-auditor (ASVS L1) at 4c9802b. Read-only live checks: bun audit, bun pm untrusted, registry metadata (10 packages), gh api (release, action tags, commit status, PR list), git ls-remote; guard tests re-run 3 files / 22 pass |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter
- [ ] Owner: rotate the Aikido API key (UF-02)
- [ ] Owner: re-check react-day-picker 10.0.3 after 2026-12-15T11:48:41Z, before merge (AR-46-03)

**Approval:** verified 2026-12-14
