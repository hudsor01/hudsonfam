---
phase: 48
slug: tests-ci-automation
status: verified
threats_open: 0
asvs_level: 1
created: 2026-12-18
---

# Phase 48 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| PR code to CI runner | Untrusted PR code builds and tests with no secrets | Source, placeholder env only |
| Registry to lockfile | Dependency install and the `effect` override | Package tarballs, advisories |
| Client to upload / image routes | Upload bytes, `size` param, recipe slug | Untrusted bytes and strings |
| Public pages to data layer | Public renders must use published-only readers | Photo ids only, no R2 keys or user ids |
| Owner to GitHub / Vercel settings | Required contexts, CRON_SECRET (owner-applied) | Settings, secret (never in repo) |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation / Evidence | Status |
|-----------|----------|-----------|-------------|-----------------------|--------|
| T-48-01 | DoS | effect ReDoS (GHSA-7589-6fvf-x4pw) | mitigate | `package.json:76-78` overrides.effect 3.22.6; `bun.lock:971` effect@3.22.6; `package-hygiene.test.ts:49-69` (passes); Audit gate green | closed |
| T-48-SC | Tampering | bun install of effect | mitigate | Lockfile entry same package, only dep list `@standard-schema/spec`, `fast-check`; `ci.yml` uses `--frozen-lockfile`; commit "fix(48-01)" scoped to effect; 48-01-SUMMARY | closed |
| T-48-02 | Tampering | unrelated packages re-resolved | mitigate | `bun install --frozen-lockfile` in ci.yml; diff-scope check recorded in 48-01-SUMMARY | closed |
| T-48-03 | Repudiation | override without removal path | mitigate | Removal condition recorded `.planning/STATE.md:149` | closed |
| T-48-04 | Info Disclosure | checkout persisted token | mitigate | `persist-credentials: false` on all 3 checkouts (ci.yml x2, audit.yml x1); `workflow-hygiene.test.ts:52-60` | closed |
| T-48-05 | EoP | workflow token scope | mitigate | `permissions: contents: read` top-level in both workflows; no `pull_request_target`, no `: write` (grep empty); `workflow-hygiene.test.ts:65,143` | closed |
| T-48-06 | Tampering | mutable action tags | mitigate | All `uses:` pinned to 40-hex SHA with version comment (ci.yml, audit.yml); `workflow-hygiene.test.ts:40` | closed |
| T-48-07 | Info Disclosure | secrets in CI build | mitigate | No `secrets.` interpolation (grep: only a comment); inert placeholder env; DATABASE_URL unset; `workflow-hygiene.test.ts:82,154` | closed |
| T-48-08 | Tampering | vulnerable dep merged | mitigate | `audit.yml` `bun audit --audit-level=high` on every PR; `audit` is a required context on main (gh api protection) | closed |
| T-48-09 | DoS | registry outage reds daily run | accept | See Accepted Risks AR-48-01 | closed |
| T-48-10 | Repudiation | scheduled workflow auto-disabled | accept | See AR-48-02 | closed |
| T-48-11 | Info Disclosure | getRecipeBySlug traversal | mitigate | `src/lib/recipes.ts:208-224` guard (empty, `_`, `/`, `\`, `..`) plus resolved-path prefix check; `recipes-slug-guard*.test.ts` pass | closed |
| T-48-12 | Tampering | image proxy `size` | mitigate | `api/images/[...path]/route.ts:66-72` allowlist, fallback medium; key from `resolveImageKey` line 129; `images-auth.test.ts:116,232` pass | closed |
| T-48-13 | Spoofing | declared MIME | mitigate | Magic-byte sniff; `photos-upload-validation.test.ts:181,197` (HEIC, SVG rejected) pass | closed |
| T-48-14 | Info Disclosure | upload 201 body | mitigate | `photos-upload-validation.test.ts:299-303` exact key set assertion | closed |
| T-48-15 | EoP | requireRole no session / bad role | mitigate | `session.ts:46,61`; `session.test.ts:39-43,88-91` redirect `/login` and `/` | closed |
| T-48-16 | Repudiation | warning suppression | mitigate | Collector in setup.ts; suppression grep empty (48-03-SUMMARY); suite passes | closed |
| T-48-17 | Repudiation | deleted tests lose coverage | mitigate | Deleted-test to cover map in 48-04-SUMMARY (D-10 order, commits 341bf6c, 322f85b) | closed |
| T-48-18 | DoS | multiple decodes | mitigate | `images-single-decode.test.ts:38` single-decode spy passes | closed |
| T-48-19 | Info Disclosure | memorial OG URLs | mitigate | `memorial-page.test.tsx:47,53` pins `/api/images/m1?size=medium` on site origin | closed |
| T-48-20 | Tampering | JSON-LD content | accept | See AR-48-03; `memorial-page.test.tsx:88-89` parses scripts as JSON | closed |
| T-48-21 | Info Disclosure | grid/lightbox title or caption | mitigate | `public-photo-pages.test.tsx` renders objects with title/caption and asserts absence; passes | closed |
| T-48-22 | Tampering | reverse tabnabbing | mitigate | `components/public-layout-footer.test.tsx:31` asserts `noopener noreferrer` | closed |
| T-48-23 | Info Disclosure | public pages bypass readers | mitigate | `public-photo-pages.test.tsx:67,108-109` Prisma not called; `public-exposure.test.ts` retained | closed |
| T-48-24 | Repudiation | coverage lost by deletion | mitigate | Cover map in 48-05-SUMMARY / commit bodies | closed |
| T-48-25 | EoP | album manage controls | mitigate | `dashboard-collection-pages.test.tsx:161,173` readOnly true for non-manager; passes | closed |
| T-48-26 | Info Disclosure | noindex metadata | mitigate | `noindex-metadata.test.ts` evaluates exported metadata objects (imports `authMetadata`) | closed |
| T-48-27 | Repudiation | connection() scan deleted | mitigate | Mutation builds for all nine pages in 48-06-SUMMARY (orchestrator addendum, line 55+): removing connection() fails the hermetic build on `/` and `/photos`; the other seven produce a route table identical to the unmutated build (already dynamic via requireRole headers or route params). CI build job runs with DATABASE_URL unset | closed |
| T-48-28 | Tampering | test-local constant copies | mitigate | `no-constant-copies.test.ts` guard passes | closed |
| T-48-29 | Info Disclosure | planning docs | mitigate | Email-pattern grep over phase docs returned no matches; CRON_SECRET value never recorded (48-HUMAN-UAT.md test 3) | closed |
| T-48-30 | EoP | merge without new gates | mitigate | gh api GET: required contexts `lint · typecheck · test`, `prisma validate · build`, `audit`, `Vercel`; strict true; enforce_admins true | closed |
| T-48-31 | Spoofing | forged cron calls | mitigate | Owner confirmed CRON_SECRET from 32 random bytes (44+ chars), 48-HUMAN-UAT.md test 3; route fails closed when unset and uses timingSafeEqual (`api/cron/purge-trash/route.ts:30-32`) | closed |
| T-48-32 | Repudiation | requirement weakened silently | mitigate | DEPS-16 change dated 2026-12-18 with owner attribution: `REQUIREMENTS.md:52,184`, `ROADMAP.md:667`, `STATE.md` | closed |
| T-48-33 | DoS | daily audit disabled | accept | See AR-48-04 | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

Post-merge evidence: PR #38 checks green on both pushes; manual Audit run on main at 26ffb5f succeeded (run 50330876722). Targeted re-run of 21 test files (246 tests) passed on 2026-12-18.

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-48-01 | T-48-09 | Registry outage can turn the daily audit red without an advisory; low impact, read the log and re-run via workflow_dispatch (STATE.md:151) | Owner (plan decision) | 2026-12-18 |
| AR-48-02 | T-48-10 | Scheduled workflow auto-disables after 60 idle days; documented in audit.yml header and STATE.md:151; any push re-arms | Owner (plan decision) | 2026-12-18 |
| AR-48-03 | T-48-20 | JSON-LD data is static (no DB strings); test parses both scripts as JSON | Owner (plan decision) | 2026-12-18 |
| AR-48-04 | T-48-33 | Daily audit silently disabled after 60 days; documented in STATE.md:151 and OWNER-CHECKLIST step 7; PR-time audit gate remains required | Owner (plan decision) | 2026-12-18 |

---

## Unregistered Flags

None.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-18 | 34 | 34 | 0 | gsd-security-auditor |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-18
