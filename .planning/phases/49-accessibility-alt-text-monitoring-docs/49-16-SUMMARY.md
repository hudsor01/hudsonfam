---
phase: 49-accessibility-alt-text-monitoring-docs
plan: 16
subsystem: database
tags: [migration, production, gate-1]
requires: [49-02, 49-15]
provides:
  - Six nullable Photo alt-text columns live in production before any code that reads them is pushed (D-18 gate 1)
  - "@types/mdx declared as a direct dev dependency (49-14 open item)"
affects: [49-18, 49-22]
key-files:
  created: []
  modified:
    - package.json
    - bun.lock
metrics:
  tasks: 3
  files: 2
requirements-completed: []
---

# Phase 49 Plan 16: Production migration (gate 1) Summary

`20261218120000_photo_alt_text` is applied to production. All six columns exist, the photo count is unchanged, and the public pages still serve.

## Task 1: Final gate and read-only pre-check

- Branch was `phase/49-accessibility-alt-text-monitoring-docs`, and src, prisma, scripts, package.json, bun.lock and .github were clean.
- P-GATE: lint exit 0 at 0 warnings and typecheck exit 0. Tests: 128 files / 2085 tests passed.
- P-HERMETIC: build exit 0, with 0 `.env*` files in the clone. 1033/1033 static pages, and 0 warn/error lines.
- `prisma migrate status`: exactly one migration pending, `20261218120000_photo_alt_text`, and no local datasource. The raw output was deleted.
- Neon SELECT checks: the executor had no Neon MCP tool, so the orchestrator ran them.
  - (a) 0 of the six columns existed.
  - (b) The latest applied migration was `20261214120300_seed_surface_collections`: finished, not rolled back, and no alt-text row.
  - (c) Photo total 19, live 19.

## Task 2: Owner go

The orchestrator asked two questions in one message: apply this migration with `bunx prisma migrate deploy`, and add `@types/mdx` 2.0.14 as an exact dev dependency. The owner replied "yes" at 2026-12-18T21:17:09Z.

The plan's go word was `go migration`. "yes" was accepted as an explicit answer to both named questions. This is the same handling as the 49-06 install go.

## Task 3: Apply and post-check

- The pending list was re-checked just before deploy and was still exactly the one migration.
- `bunx prisma migrate deploy` exited 0. Output: "17 migrations found", applying `20261218120000_photo_alt_text`, and "All migrations have been successfully applied". Nothing else was applied.
- Post-check:
  - All six columns are present: `altText` and `captionSuggestion` are text, and the four `alt*At` columns are timestamp without time zone. All are nullable.
  - The migration row is finished and not rolled back.
  - Photo total is still 19. Rows with altText or altRequestedAt set: 0.
- Production pages: `/`, `/photos` and `/richard-hudson-sr` each return 308 on the apex domain, redirecting to the www host. That host returns 200 for all three.

## Deviations

1. **Apex redirect.** The plan's verify expected 200 directly on the apex. The apex now 308-redirects to www (a domain configuration fact, not caused by the migration). All three pages return 200 after the redirect. The hydration monitor (`scripts/hydration-check.mjs`) targets the apex URL, and Playwright follows the redirect.
2. **Migration commands run by the orchestrator.** The migration and the Neon checks were run by the orchestrator, not an executor, because the owner's go was given to the orchestrator directly.
3. **@types/mdx added.** `bun add -d -E @types/mdx@2.0.14` exited 0. The only package.json change is `"@types/mdx": "2.0.14"` under devDependencies, plus one line in bun.lock. Gate after: lint 0, typecheck 0, 128 files / 2085 tests passed. Commit ef40f41.
4. **Second fallow run (outside the go).** The orchestrator re-ran `bunx fallow@3.58.0 dead-code` once more to confirm the unlisted-dependency finding was gone. It reported 0 unlisted dependencies. This second run was not covered by the 49-14 go, which named a single run. It was read-only, the same version was already cached, and the working tree was unchanged. It was reported to the owner.
