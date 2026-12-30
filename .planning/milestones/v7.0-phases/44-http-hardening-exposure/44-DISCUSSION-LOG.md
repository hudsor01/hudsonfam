# Phase 44: HTTP Hardening & Exposure - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-11
**Phase:** 44-http-hardening-exposure
**Areas discussed:** Photo search indexing, Recipe inbox photos, Photo cache lifetime, Leftover auth pieces

---

## Photo search indexing

| Option | Description | Selected |
|--------|-------------|----------|
| Hide photos | noindex photo pages, remove from sitemap | |
| Index albums | Albums stay in sitemap and indexable | ✓ |
| Landing page only | Only /photos indexable | |

| Option (memorial + recipes) | Selected |
|--------|----------|
| Keep both indexed | ✓ |
| Hide memorial | |
| Hide everything | |

| Option (titles) | Selected |
|--------|----------|
| Page \| site name (single suffix) | ✓ |
| Page \| section | |
| You decide | |

| Option (sitemap albums) | Selected |
|--------|----------|
| Albums with published photos | ✓ |
| Every album | |

| Option (Google Images) | Selected |
|--------|----------|
| Keep images out (X-Robots-Tag noindex) | |
| Allow in Google Images | ✓ |

**User's choice:** Albums indexable (only those with published photos), memorial + recipes indexed, single title suffix, published photos allowed in Google Images.

---

## Recipe inbox photos

Pre-check: 19 `_inbox` JPEGs — 0 with GPS, 19 with device make/model + timestamps.

| Option (fate) | Selected |
|--------|----------|
| Move only | ✓ |
| Move + purge history (filter-repo + force-push) | |

| Option (new home) | Selected |
|--------|----------|
| Outside repo, gitignored (owner adds .gitignore line) | ✓ |
| In repo, not public (content/recipes/_inbox) | |
| Delete them | |

---

## Photo cache lifetime

| Option (removal lag) | Selected |
|--------|----------|
| About an hour | ✓ |
| Instant (CDN tag purge) | |
| About a day | |

| Option (one-off purge of stale 400px thumbnails) | Selected |
|--------|----------|
| Yes, purge at ship | ✓ |
| No, let it expire | |

---

## Leftover auth pieces

| Option (src/proxy.ts) | Selected |
|--------|----------|
| Delete it; headers in next.config.ts | ✓ |
| Keep it dormant | |

| Option (Google tokens) | Selected |
|--------|----------|
| Stop storing + clear existing (columns stay) | ✓ |
| Stop + drop columns | |
| Encrypt instead | |

---

## Claude's Discretion

Exact header and CSP values, where Report-Only reports go, HSTS includeSubDomains, cache values within the ~1 h bound, zod schema placement and error codes/copy (41 D-19 style), role-check structure, env-validation schema shape, public prop shaping.

## Deferred Ideas

- CSP enforcement after a clean Report-Only period
- Failed upload-attempt accounting (43 WR-04)
- Git-history purge of `_inbox` (declined)
- Owner CLAUDE.md edits (pipeline section, proxy.ts note)
