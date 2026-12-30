---
phase: 45-account-lifecycle-email
plan: 09
status: complete
---

# 45-09 Summary: Resend-hosted templates (Claude-in-Chrome build)

## Task 1: Build and publish

Template build:
- Method: Resend editor > New > Template > "Upload HTML", importing `docs/email-templates/*.html` directly (no manual rebuild). The editor converts the import to its own React Email structure.
- verify-email: name `verify-email`, alias `verify-email` (the editor derives the alias from the name; View details shows it). Template id `6006fb24-f0b8-4fc8-b4d4-99702bdb0e7e`. Published: yes
- reset-password: name `reset-password`, alias `reset-password`. Template id `dd6a0ca1-5484-448b-bd59-f21528044309`. Published: yes
- Default From `The Hudson Family <hello@thehudsonfam.com>`; Subject from EMAIL_TEMPLATES; the editor's Preview text field is left empty on purpose, because the imported body already carries the hidden preheader block (filling both would duplicate it in inbox previews). Resend's publish check warns "Preview text is not set". Expected.
- Variables: `user_name` (String, fallback `there`), `action_url` (String, no fallback, so a send without it fails). Resend's publish check warns "action_url has no fallback value". Expected.
- Editor Body settings: centered, background `#faf4ea`, width 600px (the 560px card plus its 16px gutters).
- Delimiter: triple (the editor recognises `{{{user_name}}}` / `{{{action_url}}}` as variable chips, and the exported HTML keeps triple braces)
- Variable in href: yes (the button exports `href="{{{action_url}}}"`)
- Lowercase names accepted: yes
- Editor escapes user_name: no (test send with user_name `<b>x</b>`: the delivered HTML contains the raw `<b>x</b>` markup, so the preview renders it bold. Triple-brace values are inserted unescaped)

Import findings fixed in the source HTML (both files):
1. The outer `align="center"` cell centred all body text in the editor and in real clients. The UI-SPEC centres only the footer. Fix: `text-align:left` on the container table (the importer keeps table styles; it drops the inner content cell, so a fix there does not survive).
2. The importer dropped the inner cell that carried the body font stack, so paragraphs fell back to client defaults (Times New Roman in Outlook). Fix: the body font stack is inlined on every text element (wordmark, paragraphs, button link). The heading keeps Georgia.
3. The editor's default Body (560px, left-aligned, card colour) pinned the card to the left. Fixed in editor settings (above), not in the HTML.

Three throwaway drafts (auto-named "Email Verification" / "Account Verification" / an earlier `verify-email`) were deleted during iteration. The only templates left are the two published ones plus the owner's three pre-existing alert templates (untouched).

## Task 2: Test sends and owner review

Test sends (on the owner's explicit yes) from the editor's Send test dialog, to the address Resend pre-fills (the account's own, not recorded):
- verify-email: user_name `<b>x</b>`, action_url `https://example.com/verify-test`. Delivered. The button href is exactly `https://example.com/verify-test` (no tracking redirect, which confirms click tracking is off)
- reset-password: user_name `Test`, action_url `https://example.com/reset-test`. Delivered

Owner raised a colour concern; Claude confirmed the email hex values equal the live site's `:root` tokens (read from thehudsonfam.com computed styles) and offered dark-mode (light-only) or H-tile follow-ups. The owner approved as is.
Owner template review: approved

## Task 3: Reconcile

Repo reconcile: no code changes needed.
- (a) Aliases exist (`verify-email`, `reset-password`), so EMAIL_TEMPLATES aliases are unchanged
- (b) Lowercase names accepted, so `user_name` / `action_url` are unchanged
- (c) Delimiter is triple, so the HTML delimiters are unchanged
- (d) Resend does not escape triple-brace values, so `escapeUserName` stays and the name is escaped exactly once, server-side
- Source HTML import fixes (alignment, inline font stack) are already committed in 40fb5d9; full suite 1307/1307 green after them

Follow-up offered, not applied: mark both templates light-only (`color-scheme: light only`) so Apple/iCloud Mail dark mode does not re-colour them.

