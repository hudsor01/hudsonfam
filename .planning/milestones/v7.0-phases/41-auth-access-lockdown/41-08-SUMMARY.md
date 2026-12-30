---
phase: 41
plan: 08
subsystem: database / deploy gate
tags: [migration, checkpoint, deploy-gate]
requirements-completed: [AUTHZ-04]
completed: 2026-12-07
---

# Phase 41 Plan 08: Migration apply + deploy gate Summary

Owner applied the D-08 `Collection.createdById` migration to production Neon; backfill verified read-only; branch pushed; Vercel preview built successfully.

## Task 1 — Owner-applied migration (checkpoint)

- Precheck (Claude, read-only): `npx prisma migrate status` → 1 pending: `20261206210000_add_collection_created_by`.
- Owner ran `npx prisma migrate deploy` → "All migrations have been successfully applied."
- Claude ran no migrate deploy/dev or db push.

## Task 2 — Verification

**Migration status:** `npx prisma migrate status` → "Database schema is up to date!"

**Backfill (read-only SELECT, Neon `restless-glade-75250160`):**

| kind | total | with_owner | mismatch vs owner id |
|------|-------|------------|----------------------|
| album | 3 | 3 | 0 |
| surface | 2 | 0 | 2 (NULL by design — treated as owner-only) |

**Local gate:** `npm test` 590/590 · `npm run lint` clean · `npm run typecheck` clean.

**Local `npm run build`: fails for a pre-existing environment reason (not Phase 41).**
`node_modules` is a pnpm install (`node_modules/.modules.yaml`, `.pnpm/`) that ignores the committed `resolutions.kysely: 0.28.17` and places `kysely@0.29.2` under `@better-auth/kysely-adapter`, whose `node-sqlite-dialect.mjs` imports `DEFAULT_MIGRATION_TABLE` (absent in 0.29.2). Reinstalling locally would install the owner's uncommitted target `package.json`, so it was not done. Tracked by the audit's package-manager hygiene item (Phase 42). Vercel installs from `bun.lock` (with the pin) — the preview build below is the authoritative build gate.

**Push:** `git push origin milestone/v7.0-hardening` → `fd54c5c..3488854`; `origin/milestone/v7.0-hardening == HEAD`. `package.json` and `.gitignore` still uncommitted owner edits.

**Vercel preview:** deployment for `3488854` → `success`.
- Deployment URL: https://hudsonfam-7z2w78rl6-hudson-dev.vercel.app
- Branch alias (use for 41-09): https://hudsonfam-git-milestone-v70-hardening-hudson-dev.vercel.app
- Note: the preview is behind Vercel Deployment Protection (SSO 302 to vercel.com/sso-api). Unauthenticated curl probes in 41-09 need a protection-bypass token or must run from the owner's signed-in browser.

## Deviations

- Local production build could not serve as the gate (pre-existing pnpm `node_modules` drift); preview build used instead.

## Self-Check: PASSED
