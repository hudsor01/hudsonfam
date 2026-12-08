# Phase 42: Security Dependency Upgrades & Package Hygiene - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-08
**Phase:** 42-security-dependency-upgrades-package-hygiene
**Areas discussed:** Release order & PRs, Testing on shared data, Image optimizer off, Blocked upgrades

---

## Release order & PRs

| Option | Description | Selected |
|--------|-------------|----------|
| Two PRs | PR A: bun + next/sharp/prisma/aws/overrides/images, tested with Google on a preview. PR B: better-auth 1.7 + zod alone, email-tested on a preview, then Google on production | ✓ |
| One PR at the end | Everything in one production PR; the preview can test only email sign-in | |
| Better Auth first | Ship 1.7 to production first so later previews can test Google again | |

| Option | Description | Selected |
|--------|-------------|----------|
| Claude merges | Merge commit after green checks and the owner's go; watch the production deploy | ✓ |
| I merge | Owner merges on GitHub and replies "merged" | |

## Testing on shared data

| Option | Description | Selected |
|--------|-------------|----------|
| Temp album, delete | Upload one photo into "UAT – delete me" on the preview, check surfaces, delete via the app, verify in DB and R2 | ✓ |
| Production only | Run the upload check on production after merge | |
| Separate preview DB | A Neon branch plus a bucket for previews first (new infrastructure) | |

| Option | Description | Selected |
|--------|-------------|----------|
| Unban +uat-a | Unban the Phase 41 test member for the PR B email check, then re-ban | ✓ |
| New invite | Create a fresh +uat-b account | |
| Skip email check | Rely on tests plus production Google sign-in | |

## Image optimizer off

| Option | Description | Selected |
|--------|-------------|----------|
| Config only | `images.unoptimized`, drop remotePatterns, formats and Unsplash; confirm sizes unchanged | ✓ |
| Also review sizes | Retina review; bump blurry spots from thumbnail to medium | |

## Blocked upgrades

| Option | Description | Selected |
|--------|-------------|----------|
| Fix, else pin + note | Fix our code first; for upstream blockers keep the last working version, note in STATE.md, carry to the final dependency phase; wait out the 48h window | ✓ |
| Stop and ask | Pause and ask each time | |

**Notes:** Before discussion, the owner asked Claude to drive Chrome for UAT ("i have no clue what you are doing or what to do so you need to use claude in chrome to help me out with this"). Captured as D-08.

## Claude's Discretion

- The plan split within each PR, and plan order after DEPS-01.
- The read-only R2 cleanup verification method.
- How `@better-auth/cli generate` is run and its diff presented.

## Deferred Ideas

- A separate preview database and bucket.
- Larger retina thumbnails (Phase 43).
- Cleanup of the Phase 41 test data (owner decision).
- Turning off GitHub auto-delete of head branches (owner setting).
