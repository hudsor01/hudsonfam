---
phase: 45-account-lifecycle-email
plan: 09
status: in-progress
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
- Editor escapes user_name: pending test send (see Task 2)

Import findings fixed in the source HTML (both files):
1. The outer `align="center"` cell centred all body text in the editor and in real clients. The UI-SPEC centres only the footer. Fix: `text-align:left` on the container table (the importer keeps table styles; it drops the inner content cell, so a fix there does not survive).
2. The importer dropped the inner cell that carried the body font stack, so paragraphs fell back to client defaults (Times New Roman in Outlook). Fix: the body font stack is inlined on every text element (wordmark, paragraphs, button link). The heading keeps Georgia.
3. The editor's default Body (560px, left-aligned, card colour) pinned the card to the left. Fixed in editor settings (above), not in the HTML.

Three throwaway drafts (auto-named "Email Verification" / "Account Verification" / an earlier `verify-email`) were deleted during iteration. The only templates left are the two published ones plus the owner's three pre-existing alert templates (untouched).
