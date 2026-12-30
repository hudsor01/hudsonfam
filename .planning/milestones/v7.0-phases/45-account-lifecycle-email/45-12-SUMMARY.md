---
phase: 45
plan: 12
status: complete
decisions: [D-29, D-30, D-31, D-32]
commits: [8387c69]
---

# 45-12 Summary: Invite email

## Task 1: Code (8387c69)
- `EmailKind` gains `invite`; `EMAIL_TEMPLATES.invite` holds the approved copy. `docs/email-templates/invite.html` is the Resend source, with the verify layout, `EMAIL_COLORS`, and the same `user_name`/`action_url` variables.
- `email.ts`:
  - `inviteSignupUrl` uses the auth base URL (D-30).
  - `sendInviteEmail` returns a boolean and never throws (D-31). It shares the recipient cap (D-32).
  - `sendAuthEmail` is narrowed to verify/reset and uses a shared failure logger. Its behaviour is unchanged.
- `createInvite` returns `{ token, inviteUrl, emailed }`. The invite form shows a `role="status"` notice in one of two forms:
  - Sent: success tokens.
  - Not sent: warning background and border, with foreground text, because amber text on linen fails AA contrast.
- Gate: 1324/1324 tests, `tsc`, eslint and `next build` all pass.

## Task 2: Resend template
- Imported `invite.html` with Upload HTML. The `.html` input was the block-options one; the other input rejected the file, as in 45-09.
- Settings:
  - Name and alias: `invite`.
  - From: `EMAIL_FROM`.
  - Subject: `You're invited to The Hudson Family`.
  - Body: centred, `#faf4ea`, 600px.
  - Variables: `user_name` (String, fallback `there`) and `action_url` (String, no fallback).
- Published. The publish check gave the same two expected warnings as 45-09: preview text not set, and `action_url` has no fallback.
- One test send went to the Resend account's pre-filled address, with a dummy `action_url`. Resend reported "1 test email sent".

## Task 3
Pushed to the phase branch. 45-10 resumes from the invite step.
