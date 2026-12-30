# Phase 41: Auth & Access Lockdown - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-06
**Phase:** 41-auth-access-lockdown
**Areas discussed:** Existing accounts, Invites + Google, Admin vs member powers, Rejected/banned UX

Pre-discussion production query: 1 user (owner, Google), 0 invites, 3 sessions.

---

## Existing accounts

| Option | Description | Selected |
|--------|-------------|----------|
| Re-check after deploy | Final step lists production users and confirms only the owner (unexpected accounts flagged for the owner) | ✓ |
| No check | Rely on the code fix only | |

**User's choice:** Re-check after deploy

---

## Invites + Google

**Invite flow**

| Option | Description | Selected |
|--------|-------------|----------|
| Token carried via cookie | `/signup?token=` validates and sets a short-lived httpOnly cookie; both email and Google honor it | ✓ |
| Email/password only | Invitees must use email/password; Google only for existing accounts | |
| Invite link starts Google | Invite link goes straight to Google; no email/password option | |

**Email mismatch**

| Option | Description | Selected |
|--------|-------------|----------|
| Reject | Invite only works for the named email | ✓ |
| Allow | Invite email is only a hint | |

**Invite rules**

| Option | Description | Selected |
|--------|-------------|----------|
| Keep as is | Email optional, single-use, 7-day expiry | |
| Require email | Every invite must name an email | ✓ |
| Shorter expiry | Email optional, 48h expiry | |

---

## Admin vs member powers

**Member capabilities**

| Option | Description | Selected |
|--------|-------------|----------|
| Keep current, minus surfaces | Upload, create and edit albums, organize album photos; memorial and Featured owner-only | ✓ |
| Upload only | Members upload; owner and admin organize | |
| View only | Members browse only | |

**Admin role**

| Option | Description | Selected |
|--------|-------------|----------|
| Member + delete | As today: admins can also delete photos; no members/invites/memorial/Featured | ✓ |
| Drop admin | Only owner and member roles | |
| Co-curator | Admin also manages memorial and Featured | |

**Ownership**

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, shared | Any member can organize any album | |
| Own uploads only | Members change only their own photos and albums; owner and admin change everything | ✓ |

**Invite role**

| Option | Description | Selected |
|--------|-------------|----------|
| Member only | Every invite makes a member; promote later from the Members page | ✓ |
| Member or admin | Keep today's role choice on invites | |

**Album follow-up** (raised because albums have no creator column, so a migration is needed)

| Option | Description | Selected |
|--------|-------------|----------|
| No, creator only | Only the album's creator, admins and the owner can change an album, including adding photos | ✓ |
| Add own photos only | Members can add their own photos to any album | |

---

## Rejected/banned UX

**No invite**

| Option | Description | Selected |
|--------|-------------|----------|
| Friendly invite-only message | Branded "Ask Richard for an invite" plus a specific reason for used, expired or wrong-email invites | ✓ |
| Generic error | Plain "Sign up not allowed" | |

**Banned**

| Option | Description | Selected |
|--------|-------------|----------|
| Signed out + message | Sessions deleted, sent to /login with "access removed" message | ✓ |
| Silent redirect | Signed out to the homepage with no message | |

---

## Claude's Discretion

- Placeholder SVG fix approach (SEC-01)
- Member self-delete not discussed; current behavior kept (owner/admin only)
- Cookie name, max-age and validation route shape
- Implementation of hiding owner-only controls; surface labels use their own titles
- Test structure

## Deferred Ideas

None.
