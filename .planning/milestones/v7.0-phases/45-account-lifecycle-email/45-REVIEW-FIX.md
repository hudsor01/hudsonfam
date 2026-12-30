---
phase: 45-account-lifecycle-email
review: 45-REVIEW.md
fixed: [WR-01, WR-02, WR-03, WR-04, WR-05, IN-10]
deferred: [IN-01, IN-02, IN-03, IN-04, IN-05, IN-06, IN-07, IN-08, IN-09]
status: fixed
---

# 45 Review Fixes

Owner approved fixing WR-02..05 and keying the cap on recipient plus requester IP for WR-01 (D-33).

- **WR-01:** `recipientCapKey(email, source)` HMACs `email|source`. `sendAuthEmail` takes Better Auth's `request` (both callbacks pass it) and derives the source with `capSourceFromRequest`; `sendInviteEmail` uses `OWNER_SEND_SOURCE`. Tests: distinct buckets for attacker/member/owner, header parsing (first XFF entry, mapped IPv4, IPv6 /64, unknown), sendAuthEmail and invite keys.
- **WR-02:** login email and Google handlers, signup email and Google handlers catch a thrown auth client or server action, show `AUTH_COPY.requestFailed` and re-enable the buttons. Login Google now also shows the googleFailed alert for a non-429 start failure. Tests for each.
- **WR-03:** `newPasswordError` enforces the 128-character maximum; `/signup` maps server `PASSWORD_TOO_SHORT`/`PASSWORD_TOO_LONG` to the inline password error. Tests.
- **WR-04:** `advancedOptions` (the after() background handler) lives in `auth-email.ts` and is used by `auth.ts` and the lifecycle tests. New test: the reset response returns while the Resend call is still held open; existing reset tests flush after().
- **WR-05:** `handleCopy` catches a refused clipboard and toasts "Couldn't copy. Select the link and copy it manually." Test.
- **IN-10:** the invite notice shows the address lower-cased and trimmed. Test.

Info items IN-01..IN-09 are left as recorded in 45-REVIEW.md (none block the phase).

Gate: tsc clean, eslint clean, 1346/1346 tests, next build clean.
