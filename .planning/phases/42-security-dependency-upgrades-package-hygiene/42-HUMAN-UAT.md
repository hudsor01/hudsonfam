---
status: partial
phase: 42-security-dependency-upgrades-package-hygiene
source: [42-VERIFICATION.md]
started: 2026-12-09T22:32:23Z
updated: 2026-12-10T12:40:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Email/password sign-in as an existing credential user on Better Auth 1.7.29
expected: <owner>+uat-c (unbanned) signs in with the password set in 42-11 and lands on /dashboard as member (get-session role member, one new session row). After the re-ban, a reload redirects to /login and the account has 0 sessions.
result: pass
evidence: 2026-12-10 on preview hudsonfam-piz80oaxz (60f4d61, better-auth 1.7.29). Owner entered the password; page landed on /dashboard; get-session role=member, banned=false; Neon SELECT showed 1 session (createdAt 12:36:43.028Z). Re-banned on production /dashboard/members (reason "Phase 42 UAT complete"); SELECT banned=true, 0 sessions; preview reload landed on /login with a null session.

### 2. Milestone branch catch-up (D-06)
expected: after the owner runs `git merge --no-edit origin/main && git push origin milestone/v7.0-hardening`, `git log origin/milestone/v7.0-hardening..origin/main` is empty.
result: [pending]

## Summary

total: 2
passed: 1
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
