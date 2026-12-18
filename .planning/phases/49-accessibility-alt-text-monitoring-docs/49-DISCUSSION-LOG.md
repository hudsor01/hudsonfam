# Phase 49: Accessibility, Alt Text, Monitoring & Docs - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-18
**Phase:** 49-accessibility-alt-text-monitoring-docs
**Areas discussed:** AI alt-text provider, Alt-text review flow, Alt-text content rules, Hydration monitor

---

## AI alt-text provider

| Option | Description | Selected |
|--------|-------------|----------|
| Vercel AI Gateway | Claude vision via the Vercel project, OIDC auth, no key, free monthly credit | ✓ |
| Anthropic API directly | Owner creates key, prepays, adds env var | |
| Cloudflare Workers AI | Free daily allowance, needs a token, weaker vision models | |

| Option | Description | Selected |
|--------|-------------|----------|
| Right after upload, in background | `after()`; upload speed unchanged; AI failure never fails the upload | ✓ |
| During upload | Suggestion ready immediately; each photo 2-4 s slower | |

## Alt-text review flow

| Option | Description | Selected |
|--------|-------------|----------|
| Photos dashboard | Badge per card, unreviewed filter, one dialog | ✓ |
| Upload screen only | Suggestions next to each file after upload | |

| Option | Description | Selected |
|--------|-------------|----------|
| The AI suggestion before review | Real description public immediately | ✓ |
| Generic text until approved | Nothing AI-written public until approval | |

| Option | Description | Selected |
|--------|-------------|----------|
| Reject opens an empty edit box + Try again | Every photo still ends with meaningful alt | ✓ |
| Reject clears to generic | Counts as no alt text | |

## Alt-text content rules

| Option | Description | Selected |
|--------|-------------|----------|
| Never name people; describe only | No names, ages, ethnicity or identity guesses | ✓ |
| Use names from the photo title | Names reach public HTML without per-photo approval | |

| Option | Description | Selected |
|--------|-------------|----------|
| AI also suggests a caption | Dashboard-only, reviewed in the same dialog | ✓ |
| Alt text only | | |

| Option | Description | Selected |
|--------|-------------|----------|
| Same people who can edit the photo | Uploader + owner + admin | ✓ |
| Owner only | | |

## Hydration monitor

| Option | Description | Selected |
|--------|-------------|----------|
| GitHub Actions + headless Chrome | Real browser, free, outside Vercel/Cloudflare | ✓ |
| GitHub Actions, HTML-only fetch | Faster; cannot prove JS ran | |

| Option | Description | Selected |
|--------|-------------|----------|
| Hourly | | |
| Every 15 minutes | | |
| Daily | Quietest | ✓ |

| Option | Description | Selected |
|--------|-------------|----------|
| Auto-open a GitHub issue | One issue, comments on repeat, closes on green | ✓ |
| GitHub failed-run email only | | |

## Claude's Discretion

Lightbox on Radix dialog; focus-visible photo actions; auth labels; icon.tsx token module; sonner light tokens; form migrations; dead-code tooling; docs sync (CLAUDE.md local-only); alt-text schema shape; monitor time slot; gateway model choice.

## Deferred Ideas

- Upload publishes immediately (older deferred item).
- More monitored pages or faster cadence for the hydration check.
