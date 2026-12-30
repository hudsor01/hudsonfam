# Phase 45: Account Lifecycle & Email - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-12
**Phase:** 45-account-lifecycle-email
**Areas discussed:** Email provider & sender, Existing unverified members, Linking Google & password, Email look & link UX

---

## Email provider & sender

| Option | Description | Selected |
|--------|-------------|----------|
| Resend (Recommended) | Free tier ample, simple REST API, good on Vercel; DNS records in Cloudflare | ✓ |
| Postmark | Top deliverability; 100/month free, ~$15/month paid | |
| Amazon SES | Cheapest at scale; heavy setup | |
| Gmail SMTP | No domain setup; gmail.com sender, throttling, needs SMTP library | |

**User's choice:** Resend. The owner is on the paid Pro plan ($20/month).

| Option | Description | Selected |
|--------|-------------|----------|
| noreply@thehudsonfam.com | Branded, automated | |
| hello@thehudsonfam.com | Friendlier; replies need a destination | ✓ |
| Subdomain sender | Separate sending reputation; more DNS | |

| Option | Description | Selected |
|--------|-------------|----------|
| Direct HTTP API (Recommended) | fetch, no new package | ✓ |
| Official SDK | New dependency for one call | |

| Option | Description | Selected |
|--------|-------------|----------|
| Log locally, fail on Vercel (Recommended) | Console links locally; boot check on Vercel | |
| Always require the key | Every environment sends real email | ✓ |
| Silently skip | No email, no error | |

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, real sends (Recommended) | Same key in Preview scope; UAT tests the real flow | ✓ |
| Production only | Previews log links | |

**Replies question:** The owner asked for "the full extent of the Resend offerings" to be researched against the $20/month plan first. Research found:
- Inbound receiving is included on Pro.
- Forwarding replies needs a webhook route.
- Resend's MX must be the lowest priority.

A live DNS check showed the root domain already uses Cloudflare Email Routing MX, plus a strict DMARC policy.

| Option | Description | Selected |
|--------|-------------|----------|
| Cloudflare rule (Recommended) | Forward hello@ via existing Email Routing; Resend send-only | ✓ |
| Resend inbound on subdomain | Replies readable in Resend; forwarding needs a webhook route | |
| Resend inbound on root | Breaks existing Cloudflare routing | |

---

## Existing unverified members

The 2 unverified production accounts turned out to be the owner's own Phase 41/42 UAT test members (never signed in, no photos).

| Option | Description | Selected |
|--------|-------------|----------|
| Use in UAT, then delete (Recommended) | Real "existing unverified account" test case | ✓ |
| Delete now | Fresh test accounts via invites | |
| Keep as they are | Locked until they verify | |

| Option | Description | Selected |
|--------|-------------|----------|
| Auto-send + message (Recommended) | Refuse sign-in, send a fresh link, resend after cooldown | ✓ |
| Message + manual resend | Nothing sent until the user clicks resend | |

---

## Linking Google & password

| Option | Description | Selected |
|--------|-------------|----------|
| Link if verified (Recommended) | Auto-link only when the password account is verified | ✓ |
| Always link | Link whenever emails match; pre-set password persists | |
| Never auto-link | Link only from a settings screen | |

| Option | Description | Selected |
|--------|-------------|----------|
| Forgot-password flow (Recommended) | Reset link sets a password on a Google-only account | ✓ |
| Dashboard "Set password" | New settings card | |

| Option | Description | Selected |
|--------|-------------|----------|
| Owner stays Google-only (Recommended) | Single sign-in method for the owner | |
| Owner can add a password | Same rules as everyone | ✓ |

---

## Email look & link UX

| Option | Description | Selected |
|--------|-------------|----------|
| Simple branded HTML (Recommended) | Repo templates, versioned and tested | |
| Plain text only | Minimal | |
| Resend-hosted templates | Built in Resend's editor; sent by template | ✓ |

| Option | Description | Selected |
|--------|-------------|----------|
| The Hudson Family | Matches the site title | ✓ |
| Hudson Family Site | Signals automation | |
| Richard Hudson | Personal | |

| Option | Description | Selected |
|--------|-------------|----------|
| Reset 1 hour, verify 24 hours (Recommended) | Short for sensitive reset links | ✓ |
| Both 1 hour | Better Auth defaults | |
| Both 24 hours | Most forgiving | |

| Option | Description | Selected |
|--------|-------------|----------|
| Signed in, on dashboard (Recommended) | Verify and auto sign-in | ✓ |
| Login page, confirmed | Re-enter password | |

| Option | Description | Selected |
|--------|-------------|----------|
| You, in Resend's editor (Recommended) | Claude supplies copy and a checklist | |
| Claude, via the Resend API | Repo-held definitions pushed by script | |

**User's choice (free text):** "claude using the claude in chrome plugin". Claude builds and publishes the templates in the owner's Resend dashboard via Chrome. The API key stays owner-only.

---

## Claude's Discretion

- Send-helper structure, template aliases and variable names, `from` constant vs env var, idempotency strategy.
- Page copy and layout (settled by the UI-SPEC), resend cooldown, optional TanStack Form migration of touched auth forms.
- Password policy (Better Auth defaults unless research shows a problem).

## Deferred Ideas

- Resend inbound and webhook forwarding.
- Account deletion and a general account-settings page.
- Phase 44 WR-02/04/05 stay quick tasks; WR-01 stays in Phase 47.
