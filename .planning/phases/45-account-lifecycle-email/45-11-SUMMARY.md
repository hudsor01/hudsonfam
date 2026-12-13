---
phase: 45-account-lifecycle-email
plan: 11
status: complete
requirements: [ACCT-02]
---

# 45-11 Summary: UAT cleanup

## Task 1: Delete UAT accounts

Before: (SELECT, production branch)

| User id | Role | emailVerified | Banned | Photos | Sessions | Accounts |
|---------|------|---------------|--------|--------|----------|----------|
| `d6CpUru2vsdy4V8hoGG8t9vctQ61GTgv` (D-15) | member | false | true | 0 | 0 | 1 |
| `GLy6HjxNRhv9J16PLFv2iRmIpOnY9Zxa` (D-15) | member | false | true | 0 | 0 | 1 |
| `C6nLN8LNgWAme0MbhmpSXjNewokBveG8` (UAT invite) | member | true | false | 0 | 0 | 1 |
| `uk0hUMbB1JcULT6dmV0lzEsrhI9m2ILD` (UAT invite) | member | false | false | 0 | 2 | 1 |

The owner also chose to remove the four UAT invite tokens (two unused, two used): `cmxlak0tl000002p6a9ed4t8e`, `cmxm1z348000002p6sshj0ukf`, `cmxm2mn5a000007l3dextzfwr`, `cmxm2ofzh000002lraamw5fea`.

Owner delete: go (Claude ran each statement once via Neon MCP)
- `DELETE FROM "user" WHERE id IN (<4 ids above>) AND role <> 'owner'`: 4 rows
- `DELETE FROM "InviteToken" WHERE id IN (<4 ids above>)`: 4 rows

No other write was sent in this plan. (During 45-10 the owner separately approved one `emailVerified = false` UPDATE on the +family3 test row; recorded in 45-10.)

## Task 2: Post-check, STATE, owner to-do

After: 0 users, 0 sessions, 0 accounts, 0 invite tokens for those ids; owner count 1. The owner keeps the password added in UAT step 8.

STATE.md: removed the 44 WR-03 and WR-06 deferred rows (closed in this phase by D-20/D-21); 44 WR-02/04/05 unchanged. Added the Phase 45 key decisions.

### Owner to-do (Claude does not edit these files)
1. CLAUDE.md Environment Variables: add `RESEND_API_KEY  # Resend sending-only key (required in every environment; boot fails without it)`.
2. CLAUDE.md Auth section: email verification required for email/password; reset links last 1 h and verify links 24 h (via /verify/complete); Google links only into verified accounts; sends go through `src/lib/email.ts` with Resend-hosted templates `verify-email`, `reset-password`, `invite` (sources in `docs/email-templates/`); per-recipient cap 3/hour shared across all three; invites are emailed from the Members page.
3. CLAUDE.md server-only list: add `email` and `auth-email`.
