---
gsd_state_version: 1.0
milestone: v7.0
milestone_name: Security & Dependency Hardening
status: planning
last_updated: "2026-12-07T00:55:43.949Z"
last_activity: 2026-12-06 — Milestone v7.0 started
progress:
  total_phases: 9
  completed_phases: 0
  total_plans: 0
  completed_plans: 0
  percent: 0
---

# State

## Project Reference

See: `.planning/PROJECT.md` (updated 2026-12-06)

**Core value:** A single home for the Hudson family — content for everyone, and Grandma Hudson's recipes preserved and made readable for even the oldest relatives.
**Current focus:** v7.0 Security & Dependency Hardening — roadmap created (phases 41-49)

## Current Position

Phase: 41 (Auth & Access Lockdown) — not started
Plan: —
Status: Roadmap created, ready to plan
Last activity: 2026-12-06 — Milestone v7.0 started

## What's Done

- v5.0 shipped 2026-06-03 (tag `v5.0`) — 24/24 REQs, phases 32-36 complete
- v6.0 milestone scoped: requirements defined (FEAT-01..04, COLL-01..03, PHOTOS-01..03, VIS-01..02)
- v6.0 roadmap written: phases 37-40, 100% coverage

## What's Next

Plan Phase 41: Auth & Access Lockdown (`/gsd:plan-phase 41`)

- Server-enforced invite-only signup (API + Google OAuth), atomic invite consumption
- Block Better Auth admin-plugin escalation; owner-only surface collections
- Role validation, session revocation on ban/demote, placeholder XSS fix

v7.0 order: 41 Auth -> 42 Security deps -> 43 Uploads -> 44 HTTP hardening -> 45 Account/email -> 46 Remaining deps -> 47 Data integrity -> 48 Tests/CI/automation -> 49 A11y/alt text/monitoring/docs

## Deferred Items

| Category | Item | Status |
|----------|------|--------|
| future | FUTURE-01: Restore homelab Postgres → migrate data into Neon | when cluster returns |
| future | FUTURE-02: Re-enable live homelab monitoring (un-park CLOUD-04 dashboard) | when cluster returns |
| future | FUTURE-03: Remaining recipe back-matter (Menu Making, Menus section ~100, Table Service) | post-v5.0 |
| future | FUTURE-04: Recipe full-text search (ingredients/steps) | post-v4.0 |
| ops | Owner: clean up Vercel `R2_ENDPOINT` env var (drop `/hudsonfam-photos` suffix) | optional — code guard already active |
| tech-debt | WR-04: extractExifDate UTC-naive timezone issue | pre-existing, needs tz-semantics decision |
| tech-debt | 6 tsc errors in nav-footer.test.ts (TS2769 overload) | pre-existing; next build doesn't typecheck tests |

## Key Decisions (v6.0)

- `featured` collection modeled as kind=surface (same as memorial) — no new schema needed
- Single-collection membership enforced in server actions, not DB constraint — keeps `published` column as always-true plumbing (no `/api/images` auth gate changes in this milestone)
- "All Photos" = query for photos with no collectionId — no separate table or flag
- Publish toggle removed from dashboard UI; `published` column kept as always-true plumbing
- Filenames/titles hidden on all public surfaces; no rename/edit UI needed (owner confirmed)

## Blockers

(none)

## Operator Next Steps

- Review roadmap, then /gsd:plan-phase 41
