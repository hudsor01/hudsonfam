---
phase: 47
slug: correctness-data-integrity
status: verified
threats_total: 78
threats_closed: 78
threats_open: 0
asvs_level: 1
block_on: high
created: 2026-12-17
audited_head: 7ee2ecb
---

# Phase 47 - Security

> Per-phase security contract: threat register, accepted risks, and audit trail.
> Register: every `<threat_model>` row in 47-01..47-21-PLAN.md. That is 78 unique IDs: T-47-01..T-47-75, T-47-77, T-47-78 and T-47-SC. There is no T-47-76 in any PLAN; it appears only as a commit-hygiene row in 47-VALIDATION.md (see Unregistered items). Dispositions: 75 mitigate, 3 accept.
> Evidence comes from the code at 48482a9 (Phase 47 merge 0c8f3fd plus review fixes). The 12 core test files for these mitigations were re-run at audit: 12 files, 409 tests, all pass. Operational mitigations (migrations, deploy, cron) cite the 47-14..47-21 SUMMARY records; no production system was touched by this audit.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| migration files -> production Neon | DDL and data fixes run with owner credentials | schema, user/role data |
| local rehearsal -> .env.local | Prisma config loads `.env.local`; must never target production | DB credentials |
| browser -> server actions / API routes | untrusted ids, order arrays, uploads, `?page=` | user input |
| internet -> /api/cron/purge-trash | anyone can GET; only Vercel Cron holds the secret | bearer secret |
| anonymous visitor / CDN -> /api/images, public readers | published, non-trashed photos only | photo bytes, ids |
| shared runtime cache -> public readers | cached public data must not leak or go stale | photo ids |
| npm registry -> bun.lock | `@vercel/functions` enters the build | third-party code |
| app -> Neon pooled endpoint | TLS and connection lifecycle | DB traffic |
| local branch -> public GitHub repo | repo is public | all committed content |
| preview deployment -> production DB/R2 | UAT writes real rows | production data |
| branch -> main | production deploys on merge | whole phase |

---

## Threat Register

Status: closed = mitigation verified in code/config or by recorded operational evidence. Plans 47-13 and 47-18 were superseded by D-22 (no external backup); verified at audit: `.github/workflows/` holds only `ci.yml`, no file in the repo outside `.planning/` references a backup bucket, backup role, rclone, pg_dump or backup secrets, and removal commit 00847f3 is in history.

| Threat ID | Category | Component | Disposition | Mitigation / Evidence | Status |
|-----------|----------|-----------|-------------|------------------------|--------|
| T-47-01 | Tampering | M2 enum conversion | mitigate | `prisma/migrations/20261214120100_*/migration.sql:33,37,42` `ALTER COLUMN ... TYPE ... USING`; RAISE guards at :13,16,19; `schema-integrity.test.ts:131` forbids `DROP COLUMN` (and :237 forbids UPDATE/DELETE/DROP in M4); no `DROP COLUMN` in any 20261214 migration | closed |
| T-47-02 | Tampering | M3 data fixes | mitigate | `20261214120200_*/migration.sql` guards RAISE at :37-46, fixes scoped to D-20; guard rollback asserted in schema-integrity.test.ts; production apply compared baselines in 47-16-SUMMARY (counts MATCH) | closed |
| T-47-03 | Denial of Service | rehearsal hitting production | mitigate | 47-01-SUMMARY: every Prisma CLI call carried an inline `127.0.0.1` URL, host-checked, no Neon call; evidence is the SUMMARY record (probes live in gitignored `generated/`) | closed |
| T-47-04 | Denial of Service | old prod code vs enum columns | mitigate | old-client probe recorded in 47-01-SUMMARY and re-run on the migrated rehearsal DB in 47-15-SUMMARY ("unchanged generated/prisma client ran against migrated DB"); live smoke after apply | closed |
| T-47-05 | Information Disclosure | committed migration/test files | mitigate | `.gitignore` ignores `generated/` and `.env*`; committed SQL/tests use synthetic ids only (47-01-SUMMARY) | closed |
| T-47-06 | Elevation of Privilege | user deletion | accept | see Accepted Risks log (AR-47-01). No delete-user path in `src/` (`grep` of user delete: none) | closed |
| T-47-07 | Tampering | one-off prod scripts | mitigate | `scripts/` holds no fix-photo-data/verify-db-state; `prisma/seed-content.ts` absent; `scripts-guard.test.ts:9-10,42` fails on UUID/cuid literals | closed |
| T-47-08 | Information Disclosure | committed script ids | mitigate | files removed from HEAD; same guard test blocks new ids (history retained by decision) | closed |
| T-47-09 | Spoofing | Google OAuth redirect origin | mitigate | `src/lib/auth-origins.ts` PRODUCTION_URL stays on the apex (comment :6-11); `site.ts` states it is deliberately not used for auth; `auth-origins.test.ts` and `site-url.test.ts` pass | closed |
| T-47-10 | Tampering | canonical host drift | mitigate | single `SITE_URL` in `src/lib/site.ts`; `site-url.test.ts` forbids the apex literal under `src/app` and `src/components` (passes) | closed |
| T-47-11 | Elevation of Privilege | deletePhoto | mitigate | `src/lib/dashboard-actions.ts:122` `requireRole(["owner","admin"])` is the first statement | closed |
| T-47-12 | Tampering | deletePhoto input | mitigate | `dashboard-actions.ts:123` `idSchema.safeParse` before query; `:125-128` `updateMany({ where: { id, deletedAt: null } })`, count 0 -> NOT_FOUND | closed |
| T-47-13 | Repudiation | who trashed | mitigate | `dashboard-actions.ts:127` writes `deletedById: session.user.id`; FK SET NULL in `20261214120200` migration :57 | closed |
| T-47-14 | Denial of Service | accidental permanent loss | mitigate | `deletePhoto` only sets `deletedAt`/`deletedById` (no row or R2 delete); `TRASH_RETENTION_DAYS = 30` in `soft-delete.ts` | closed |
| T-47-15 | Information Disclosure | public readers / sitemap | mitigate | `src/lib/photo-queries.ts:23` `PUBLISHED_PHOTO = { photo: PUBLIC_PHOTO }`, `:86` public uncollected, nested `_count` and cover `:114-135`; `src/app/sitemap.ts:51` `photo: PUBLIC_PHOTO`; `soft-delete-filters.test.ts` MUST_FILTER passes | closed |
| T-47-16 | Information Disclosure | album cover | mitigate | `photo-queries.ts:133-136` cover only if `published && deletedAt === null`, else first visible photo | closed |
| T-47-17 | Information Disclosure | dashboard lists | mitigate | `NOT_DELETED` in `dashboard/page.tsx:16,21`, `photos/page.tsx`, `featured/page.tsx:24,66`, `memorial/page.tsx:16`, `getUncollectedPhotos`; source-scan test passes | closed |
| T-47-18 | Information Disclosure | memorial / Featured managers | mitigate | `memorial/page.tsx:16` and `featured/page.tsx:24` `photo: NOT_DELETED` in includes/counts | closed |
| T-47-19 | Tampering | Featured cap accounting | mitigate | `collection-actions.ts:114-118` and `api/photos/route.ts:185-187` count `photo: NOT_DELETED` against `FEATURED_MAX`; public grid `take: FEATURED_MAX` (`photo-queries.ts:40`) | closed |
| T-47-20 | Information Disclosure | future regressions | mitigate | `soft-delete-filters.test.ts` source scan over `src/app` + `src/lib` with reasoned, self-checking ALLOWLIST (3 entries) | closed |
| T-47-21 | Tampering | reorderCollectionPhoto input | mitigate | `collection-actions.ts:192-216` zod ids, `new Set(supplied).size` distinct check, members counted with `photo: NOT_DELETED`, mismatch -> INVALID_INPUT; positions server-side | closed |
| T-47-22 | Tampering | concurrent adds/reorders | mitigate | `collection-actions.ts:127` and `:224` `tx.$queryRaw` tagged template (bound parameter) `FOR UPDATE` first in the transaction; `api/photos/route.ts:261` same; no `queryRawUnsafe`/`executeRawUnsafe` anywhere in `src` | closed |
| T-47-23 | Elevation of Privilege | trashed photos added/published | mitigate | `collection-actions.ts:103,294` NOT_FOUND on `deletedAt !== null`; `:300` guarded `updateMany` with `...NOT_DELETED` | closed |
| T-47-24 | Denial of Service | Featured cap | mitigate | cap enforced in action (`:114-118`) and route (`:185-187`) | closed |
| T-47-25 | Spoofing | album slug shadowing a surface | mitigate | `src/lib/slug.ts:36` `RESERVED_SLUGS = [FEATURED_SLUG, "memorial"]` after NFKD fold; `collection-actions.ts:327` SLUG_RESERVED; `/photos` holds only `[album]/` | closed |
| T-47-26 | Tampering | slug input | mitigate | `slug.ts:14-25` charset `[a-z0-9-]`, 60-char cap; slug built from zod-validated title at `collection-actions.ts:326`, never client-supplied | closed |
| T-47-27 | Denial of Service | slug collision loop | mitigate | `collection-actions.ts:43` `SLUG_ATTEMPTS = 10`, loop `:332`, then SLUG_TAKEN `:357` | closed |
| T-47-28 | Information Disclosure | error rendering | accept | see Accepted Risks log (AR-47-02); messages are fixed copy strings | closed |
| T-47-29 | Tampering | ?page= parsing | mitigate | `src/lib/pagination.ts:8` `z.coerce.number().int().min(1).catch(1)`; out-of-range redirect `photos/page.tsx:57`, `trash/page.tsx:40` | closed |
| T-47-30 | Denial of Service | huge page/size | mitigate | `pagination.ts:6` fixed `DASHBOARD_PAGE_SIZE = 48` (never read from request); redirect clamps page before list query | closed |
| T-47-31 | Elevation of Privilege | Photos page access | mitigate | `photos/page.tsx:36` `requireRole(["owner","admin","member"])` in the page itself, before queries | closed |
| T-47-32 | Spoofing | cron endpoint | mitigate | `api/cron/purge-trash/route.ts:26-28` `!!secret && timingSafeEqual(sha256(given), sha256("Bearer "+secret))`; unset secret -> 401; `env.ts:46` secret min 32 chars | closed |
| T-47-33 | Denial of Service | cron endpoint | mitigate | route reads no query params; `trash.ts` `PURGE_BATCH = 100`, cutoff from `trashCutoff(now)`; unauthenticated -> 401 | closed |
| T-47-34 | Information Disclosure | cron response / logs | mitigate | Response is counts only with `NO_STORE_HEADERS` (route :38) and the `console.info` line is counts only. The audit found that a genuine per-object R2 failure put object keys into the logged error. Fixed in 7ee2ecb: `deleteImageFiles` (`src/lib/images.ts`) now throws `DeleteObjects failed for <n> object(s): <codes>`, codes only, and `src/__tests__/lib/images.test.ts` asserts the message has no key, path or provider text | closed (fixed 7ee2ecb) |
| T-47-35 | Elevation of Privilege | restore/purge/empty | mitigate | `src/lib/trash-actions.ts:29,49,65` `requireRole(["owner"])` first, then `idSchema` (:30,50) | closed |
| T-47-36 | Tampering | restore vs purge race | mitigate | `trash.ts` `deleteMany({ where: { id, deletedAt: { not: null } } })`, R2 cleanup only when `count === 1`; restore uses `deletedAt: { not: null }` guard (`trash-actions.ts:33`) | closed |
| T-47-37 | Information Disclosure | image proxy | mitigate | `api/images/[...path]/route.ts:96-101` trashed -> 404 `NO_STORE_HEADERS` unless owner session; `:186` owner gets private/no-store; residual CDN copy accepted (AR-47-03) | closed |
| T-47-38 | Elevation of Privilege | Trash page | mitigate | `photos/trash/page.tsx:31` `requireRole(["owner"])` first; actions re-check owner | closed |
| T-47-39 | Information Disclosure | Trash link / counts | mitigate | `photos/page.tsx:50` TRASHED count only when `isOwner`; Trash link in `{isOwner && ...}` (:105-112) | closed |
| T-47-40 | Tampering | accidental permanent loss | mitigate | `photos/trash/trash-grid.tsx` imports and uses AlertDialog for Delete permanently and Empty Trash (header comment :35); `trash-page.test.tsx` passes | closed |
| T-47-41 | Information Disclosure | trash thumbnails | mitigate | thumbnails go through `/api/images/{id}?size=thumbnail`, owner-only branch in the image route (T-47-37 evidence) | closed |
| T-47-42 | Information Disclosure | cached readers | mitigate | `photo-queries.ts` `"use cache: remote"` readers apply `PUBLIC_PHOTO` inside the cached function, return `{ id }` only; dashboard reader `getUncollectedPhotos` has no cache directive | closed |
| T-47-43 | Information Disclosure | stale trashed photo | mitigate | `updateTag(PUBLIC_PHOTOS_TAG)` in `deletePhoto` (:131) and collection/trash actions; cron `revalidateTag(tag, { expire: 0 })`; `cache-tags.test.ts` enforces coverage; `cacheLife("hours")` backstop; preview invalidation checked in 47-19-SUMMARY | closed |
| T-47-44 | Denial of Service | cache-key flooding via slugs | mitigate | `photo-queries.ts:142,159` `ALBUM_SLUG_RE = /^[a-z0-9-]{1,80}$/` returns null before the cached lookup | closed |
| T-47-45 | Tampering | updateTag misuse | mitigate | `cache-tags.test.ts:217-240`: `updateTag` only in `"use server"` modules, route handlers never call it, every `revalidateTag` has two args (passes) | closed |
| T-47-SC | Tampering | bun add @vercel/functions | mitigate | `package.json:31` exact pin `"@vercel/functions": "3.13.0"`; 47-12-SUMMARY registry evidence (16-name tree, >= 48h, no install scripts), owner "approved" 2026-12-14, `bun pm untrusted` 0 | closed |
| T-47-46 | Denial of Service | connection exhaustion | mitigate | `src/lib/prisma.ts:29-39` `max: 10, min: 0, idleTimeoutMillis: 5_000`, `attachDatabasePool(pool)`; `prisma-pool.test.ts` passes | closed |
| T-47-47 | Information Disclosure | TLS to Neon | mitigate | `prisma.ts:18-21,30` `withStrictSsl` rewrites to `sslmode=verify-full` | closed |
| T-47-48 | Information Disclosure | dump exposure (47-13) | mitigate | superseded by D-22, surface removed (no backup workflow, no artifact upload) | closed |
| T-47-49 | Information Disclosure | secrets in logs (47-13) | mitigate | superseded by D-22, surface removed | closed |
| T-47-50 | Elevation of Privilege | over-broad backup credentials (47-13) | mitigate | superseded by D-22, surface removed (no backup secrets referenced) | closed |
| T-47-51 | Tampering | rclone / PGDG supply chain (47-13) | mitigate | superseded by D-22, surface removed (no rclone/pg_dump refs) | closed |
| T-47-52 | Tampering | backup destruction (47-13) | mitigate | superseded by D-22, surface removed | closed |
| T-47-53 | Repudiation | silent backup failure (47-13) | mitigate | superseded by D-22, surface removed; recovery now Trash + Neon PITR per `docs/recovery-runbook.md` | closed |
| T-47-54 | Tampering | production schema (M1) | mitigate | 47-14-SUMMARY: explicit per-migration go recorded verbatim, duplicate-group count MATCH | closed |
| T-47-55 | Denial of Service | table lock / failed apply | mitigate | 47-14-SUMMARY: additive DDL applied, failure path read-only; no failure occurred | closed |
| T-47-56 | Information Disclosure | SUMMARY contents | mitigate | 47-14-SUMMARY holds counts and booleans only (reviewed, no hosts/ids/emails) | closed |
| T-47-57 | Tampering | enum conversion apply | mitigate | USING cast, no DROP COLUMN (T-47-01 evidence); 47-15-SUMMARY owner go and post-apply checks | closed |
| T-47-58 | Denial of Service | old main code vs enums | mitigate | 47-15-SUMMARY: old client ran against migrated DB, live smoke after apply | closed |
| T-47-59 | Elevation of Privilege | role values | mitigate | `UserRole` enum via M2 `ALTER COLUMN "role" TYPE "UserRole"` (migration :33) makes out-of-set roles impossible; applied in production per 47-15-SUMMARY | closed |
| T-47-60 | Tampering | data fixes (M3) | mitigate | fixes scoped to orphan/duplicate rows; 47-16-SUMMARY baseline counts photos 19 / collections 5 / memberships 14 identical before and after | closed |
| T-47-61 | Tampering | partial apply | mitigate | single-transaction migration with RAISE guards; rollback rehearsed (schema-integrity.test.ts, 47-01-SUMMARY); applied cleanly | closed |
| T-47-62 | Repudiation | photo history | mitigate | `Photo_uploadedById_fkey ... ON DELETE RESTRICT` (M3 :54); SetNull elsewhere (:57-66) | closed |
| T-47-63 | Information Disclosure | 47-16 SUMMARY | mitigate | 47-16-SUMMARY has counts, positions and slugs only | closed |
| T-47-64 | Tampering | seed | mitigate | `20261214120300_seed_surface_collections` uses `ON CONFLICT (slug) DO NOTHING`; 47-17-SUMMARY: inserted nothing, collection count 5 = baseline | closed |
| T-47-65 | Tampering | schema drift | mitigate | 47-17-SUMMARY: read-only `migrate diff --exit-code` exit 0 "No difference detected" | closed |
| T-47-66 | Information Disclosure | credentials in conversation (47-18) | mitigate | superseded by D-22, surface removed (no backup credentials exist) | closed |
| T-47-67 | Elevation of Privilege | backup_ro role (47-18) | mitigate | superseded by D-22, surface removed (role never created; no refs in repo) | closed |
| T-47-68 | Tampering | rehearsal touching production (47-18) | mitigate | superseded by D-22, surface removed (47-18 closed without execution) | closed |
| T-47-69 | Elevation of Privilege | over-scoped R2 tokens (47-18) | mitigate | superseded by D-22, surface removed (no second bucket or tokens) | closed |
| T-47-70 | Information Disclosure | pushed content | mitigate | `.gitignore` covers `.env*`, `generated/`, `CLAUDE.md`; clean working tree at audit; push only on explicit owner go (47-19-SUMMARY) | closed |
| T-47-71 | Tampering | UAT on shared prod data | mitigate | 47-19-SUMMARY SELECT-only before/after snapshot: non-UAT Photo rows 19, CollectionPhoto 14, md5 digests identical, photos created since T0 = 0, all UAT rows deleted | closed |
| T-47-72 | Spoofing | cron on preview | mitigate | 47-19-SUMMARY: preview GET `/api/cron/purge-trash` = 401; route fails closed (T-47-32) | closed |
| T-47-73 | Tampering | unreviewed merge | mitigate | 47-20-SUMMARY: CI (lint/typecheck/test) and Vercel green on head 23e2876 before merge, `--match-head-commit` pinned, owner reply "you can merge" recorded. Deviation: plan said the owner merges in the GitHub UI and Claude never merges; the owner instead authorised Claude to merge. The control intent (explicit owner approval, green checks, no unreviewed merge) is met | closed (deviation noted) |
| T-47-74 | Information Disclosure | PR text | mitigate | 47-20-SUMMARY: PR body follows the no-ids/hosts/emails interface; deviation noted there (body written after the go, in one approval) | closed |
| T-47-75 | Spoofing | production cron | mitigate | 47-21-SUMMARY: unauthenticated GET = 401 with `cache-control: no-store`; vercel-cron call 200 with counts only (`purged 0, failed 0, remaining 0`) | closed |
| T-47-77 | Tampering | duplicates recreated by old code | mitigate | 47-21-SUMMARY: post-merge duplicate (collectionId, sortOrder) groups = 0 | closed |
| T-47-78 | Information Disclosure | UAT photos public | accept | see Accepted Risks log (AR-47-04); UAT photos were non-personal test patterns, all deleted (47-19-SUMMARY) | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-47-01 | T-47-06 | No delete-user path exists or is added (D-04). Restrict/SetNull FKs only constrain future database-level deletes. | owner (CONTEXT D-04 / plan 47-01) | 2026-12-14 |
| AR-47-02 | T-47-28 | Collection-create error messages are fixed copy strings with no server detail; low value to an attacker. | owner (plan 47-07) | 2026-12-14 |
| AR-47-03 | T-47-37 | CDN residue after trash/purge. An image the public site already served can stay in the Vercel CDN for up to 55 minutes (and 5 minutes in a browser). Trash is not an instant takedown. Documented in `docs/recovery-runbook.md:17` and in the image route comment (`route.ts:94`). The uncached owner path is private/no-store. | owner (plan 47-09, D-18) | 2026-12-14 |
| AR-47-04 | T-47-78 | UAT photos were public from add-to-album until permanent deletion; they were non-personal test patterns, so no privacy impact. All were deleted at the end of UAT. | owner (plan 47-19) | 2026-12-14 |
| AR-47-05 | D-22 residual | No external backup. Recovery is the 30-day Trash plus Neon point-in-time restore; a purge is final. Owner decision to avoid cost and upkeep. | owner (CONTEXT D-22) | 2026-12-15 |

*Accepted risks do not resurface in future audit runs.*

---

## Unregistered Items

- Threat Flags: all 47-01..47-13 SUMMARY `## Threat Flags` sections map to registered IDs or say "None". 47-14..47-21 SUMMARYs have no Threat Flags section. No `unregistered_flag` entries. Informational notes recorded in SUMMARYs: 47-12 (`@vercel/functions` re-exports OIDC helpers that can spawn the Vercel CLI; only `attachDatabasePool` is imported and called), 47-09 (R2 key in failure log, registered above as the T-47-34 gap).
- ID discrepancy: the audit request listed 77 IDs (T-47-01..77, 74 mitigate). The PLAN registers contain 78 (T-47-SC and T-47-78 are extra, T-47-76 is absent). T-47-76 appears only in 47-VALIDATION.md line 100 as a "SUMMARYs committed" row with no register entry. Treated as a process step, not a threat.

---

## Open Threats

None. T-47-34 was open at the first audit and was fixed in 7ee2ecb (see the register).

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-17 | 78 | 77 | 1 | gsd-security-auditor (Claude), head 48482a9 |
| 2026-12-18 | 78 | 78 | 0 | Claude (orchestrator): T-47-34 fixed in 7ee2ecb; typecheck, lint, 1792 tests and the hermetic build pass |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed (T-47-34 fixed in 7ee2ecb)
- [x] `status: verified` set in frontmatter
