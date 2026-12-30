---
phase: 45-account-lifecycle-email
plan: 10
status: complete
requirements: [ACCT-01, ACCT-02, ACCT-03, ACCT-04]
---

# 45-10 Summary: Preview UAT

Full record: `45-HUMAN-UAT.md`.

## Task 1: Push
Branch `phase/45-account-lifecycle-email` pushed on the owner's go; the Vercel preview (branch alias) built from each push.

## Task 2: Smoke checks and headers
- Curl hits Vercel Deployment Protection (302 to SSO), so the four smoke checks ran in the owner's signed-in Chrome: all pass.
- UAT accounts (D-15): the two kept unverified members, Photo count 0. Both turned out banned (Phase 44 UAT), so steps 4-5 used a fresh invite account instead.
- First real email (sign-up verify): From `The Hudson Family <hello@thehudsonfam.com>`, `dkim=pass header.d=thehudsonfam.com`, `dmarc=pass`, SPF pass.

## Task 3: UAT
Steps 0-9 pass, step 10 n/a (no unverified credential account on a Google address the owner controls; the automated linking test covers D-17).

Found and fixed during UAT:
1. Invite emails were missing entirely: the owner expected invites to arrive by email. Added as plan 45-12 (D-29..D-32), built and verified end to end.
2. Preview `RESEND_API_KEY` was stale (`reason: auth`); the owner replaced it in Production and Preview, preview redeployed.
3. Chrome's native validation bubble on the auth forms (owner: off-brand). All four auth forms now use `noValidate` with themed inline field errors, `aria-invalid`/`aria-describedby`, focus on the first invalid field, and no request until valid (2dfd5b1, a26ce27). Tests: 1328/1328 before the follow-up, reset test extended after.
4. Step 5 first attempt was invalid (the test account had already clicked its verify link). On the owner's explicit yes, Claude ran one UPDATE setting `emailVerified = false` on that test row only, then the owner re-ran step 5: pass.

Earlier in this plan, D-28 moved verification sends to `after()` so the signed-out resend endpoint cannot reveal account existence by timing (0599b83).

Every send type (invite, sign-up, sign-in, resend, reset) arrived, so the `after()` background handler works on Vercel (RESEARCH A5).

## For 45-11
Ids to delete are listed at the end of `45-HUMAN-UAT.md` (four users, two pending invites). The owner's step-8 password stays unless they choose otherwise.
