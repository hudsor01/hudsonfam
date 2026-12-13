# Phase 46 Discussion Log

**Date:** 2026-12-13
**Areas discussed:** all four offered

## Setup (before discussion)
- Owner chose to land package.json through Phase 46 (with bun.lock, one major at a time) rather than committing it alone (CI uses `--frozen-lockfile`).
- Owner chose to stop tracking CLAUDE.md (gitignored, `git rm --cached`, commit fa70e50).

## motion: remove or upgrade
- Options: Remove it (recommended) / Upgrade to 15.0.2
- Selected: **Remove it** (also date-fns and @tanstack/zod-form-adapter, both unused)

## Version source of truth
- Options: package.json wins (recommended) / REQUIREMENTS wins
- Selected: **package.json wins**; REQUIREMENTS DEPS-06..14 updated to match

## bun 1.4.5 + Node 26 runtime
- Options: All in this phase (recommended) / bun only / Neither now
- Selected: **All in this phase** (Vercel dashboard changes only on owner go)

## PR shape
- Options: One PR, commit per major (recommended) / One PR per major
- Selected: **One PR, commit per major**

## Deferred
- 45 review IN-01..IN-09, Phase 44 WR-02/04/05, Resend Full-access keys
