# Phase 45: Human UAT (preview)

Preview URL: https://hudsonfam-git-phase-45-account-lifecycle-email-hudson-dev.vercel.app (branch alias). UAT started on deployment hudsonfam-ikmjyutf6 at commit 86d1dbb (includes D-28 and the 45-12 invite email); steps 7-9 ran after the auth-form validation fix (a26ce27). Smoke checks below ran on the earlier deployment hudsonfam-l2llkgqt3 (0599b83); 45-12 does not touch those routes.

## Smoke checks (Task 2)

Curl gets 302 to Vercel SSO (Deployment Protection), so the checks ran in the owner's signed-in Chrome session:

| Check | Expected | Result |
|-------|----------|--------|
| `/login` | renders (no 500 boot failure) | pass: sign-in page renders |
| `/verify/complete?error=TOKEN_EXPIRED` | `/login?error=TOKEN_EXPIRED` | pass: lands there, shows "This verification link is invalid or has expired. Sign in to get a new one." |
| `/verify/complete?error=<script>&callbackURL=https://evil.example` | `/login?error=INVALID_TOKEN` | pass: same host, `error=INVALID_TOKEN`, callbackURL ignored |
| `/verify/complete` (no session) | `/login?verified=1` | pass: shows "Your email is verified. Sign in to continue." |

## UAT accounts (D-15):

Unverified credential accounts (SELECT only, production DB shared with previews):
- `d6CpUru2vsdy4V8hoGG8t9vctQ61GTgv`, createdAt 2026-12-07 23:50:40
- `GLy6HjxNRhv9J16PLFv2iRmIpOnY9Zxa`, createdAt 2026-12-09 22:01:22

Photo count for both: 0

Both kept UAT members are banned (left over from Phase 44 UAT), so a banned account cannot exercise steps 4-5. Those steps use the pending +family3 invite (created on production before 45-12 reached it, so no email was sent and that address's recipient cap is untouched): sign up on the preview, leave it unverified, then run steps 4-5.

## Header check (Task 2)

Pass (owner, Gmail "Show original" on the +family4 verify email, 2026-12-13): From `The Hudson Family <hello@thehudsonfam.com>`, SPF PASS, DKIM PASS with domain thehudsonfam.com, DMARC PASS. Delivered after 1 second. Normalized: `dkim=pass header.d=thehudsonfam.com`, `dmarc=pass`.

## Results (Task 3)

| Step | Check | Result | Notes |
|------|-------|--------|-------|
| 0 | Invite email (45-12): Members shows "Invite sent to …"; email arrives; Accept invite opens /signup on the preview | pass (owner: flow worked end to end) | First try failed with `reason: auth` (stale RESEND_API_KEY in Vercel); owner replaced the key for Production + Preview, preview redeployed, second try sent and arrived. |
| 1 | Verify link lands on /dashboard signed in; link points at preview host | pass (owner) | DB (SELECT): +family4 user `C6nLN8LNgWAme0MbhmpSXjNewokBveG8` emailVerified true, role member, 1 session, invite consumed, 1 credential account. Added to 45-11 cleanup. |
| 2 | Re-open link in private window: /login "Your email is verified" | pass (Claude) | Link read from the sent email in the Resend dashboard (button href points at the preview host, no tracking domain: D-07); opened in a Chrome profile with no preview session: /login?verified=1 "Your email is verified. Sign in to continue." |
| 3 | Tampered token: invalid-link message | pass (Claude) | /api/auth/verify-email with a forged token: /login?error=INVALID_TOKEN "This verification link is invalid or has expired. Sign in to get a new one." |
| 4 | UAT member 1, wrong password: "Sign in failed", no email | pass (owner) | Ran on the +family3 invite account (the 45-06 UAT accounts are banned). Log: `POST /api/auth/sign-in/email` 401, "Sign in failed". |
| 5 | UAT member 1, right password: unverified alert, countdown, email; resend works | pass (owner) | First attempt invalid: the owner had already clicked the sign-up verify link, so the account was verified and sign-in went straight to the dashboard. With owner approval, `emailVerified` was set back to false on that one test row (Neon UPDATE by id). Retest: "Verify your email to sign in. We just sent a new link to … It expires in 24 hours.", "Resend in 56s" countdown; after it ended, resend showed "Another link is on its way." and the email arrived. The focused password field's primary-coloured border is the focus style, not an error. |
| 6 | /forgot unknown address: generic text, no email | pass (Claude) | example.com address with no account: "Check Your Email" generic text with the 1-hour line; Resend sent list shows no new email. |
| 7 | /forgot new address: reset email, short-password inline error, success, reuse "Link expired" | pass (owner, after fix) | Ran on +family4. First short-password submit showed Chrome's native validation bubble (unstyled), so all four auth forms moved to noValidate + themed inline field errors (2dfd5b1, a26ce27; the reset hint hides while the error shows). Retest on the redeployed preview: red border + "Use at least 8 characters." inline, no request; valid password set, sign-in reached the dashboard; reused link showed "Link expired" with "Request a new link". |
| 8 | Owner (Google-only) adds a password via reset; role unchanged; Google still works | pass (owner) | DB (SELECT): owner user `GfEHAyEFnvZJJyOzYy8M5Qjc4vVzM5yk` now has a credential account (added 21:06 UTC) beside the existing google account, role still owner, emailVerified true. Password sign-in reached the dashboard with Members and Memorial; Google sign-in afterwards landed on the same dashboard. |
| 9 | Google consent cancelled: "Google sign-in didn't work..." | pass (owner) | Google skipped its consent screen while the site's grant existed, so the owner removed the grant in their Google account connections, picked the account, then cancelled on the consent screen: /login showed the googleFailed copy. |
| 10 | Optional: unverified Google link refused | n/a | No unverified credential account whose address is a Google account the owner controls; covered by the automated linking test (D-17). |

**Outcome:** steps 0-9 pass, step 10 n/a. Two issues found and fixed during UAT: the stale preview RESEND_API_KEY (owner replaced it) and the browser's native validation bubble on the auth forms (replaced by themed inline field errors, 2dfd5b1 and a26ce27). Sends from invite, sign-up, sign-in, resend and reset all arrived, so the after() background handler works on Vercel (RESEARCH A5).

**For 45-11 cleanup (ids only):** UAT members `d6CpUru2vsdy4V8hoGG8t9vctQ61GTgv`, `GLy6HjxNRhv9J16PLFv2iRmIpOnY9Zxa`; invite accounts `C6nLN8LNgWAme0MbhmpSXjNewokBveG8` (+family4) and `uk0hUMbB1JcULT6dmV0lzEsrhI9m2ILD` (+family3); pending unused invites for the +family and +family2 aliases. The owner keeps the password added in step 8 unless they choose to remove it.

## Post-review-fix send smoke (45-VERIFICATION)

Pass (owner, preview at 300ebc7): invite email sent and arrived, sign-up verify email arrived and verified the account, owner reset email arrived and the reset completed. Vercel logs show no `[email]` error or cap lines. Test account `AipYZlTdpui6FGYVEJxb778T9AgT6tXb` (+family5) and invite `cmxmfhvwz000002ouyyappzjp` deleted on the owner's go (1 user row, 1 invite row; post-check 0 users, sessions, accounts and invites for those ids; owner count 1).

