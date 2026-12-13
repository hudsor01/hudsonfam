---
phase: 45-account-lifecycle-email
plan: 08
status: complete
---

# 45-08 Summary: Resend domain, DNS, API key (human checkpoints)

## Task 1: Preflight

DNS before: (dig +short, 2026-12-12)
- Root MX: `4 route1.mx.cloudflare.net.`, `60 route2.mx.cloudflare.net.`, `69 route3.mx.cloudflare.net.` (Cloudflare Email Routing)
- Root SPF: `v=spf1 include:_spf.mx.cloudflare.net -all`
- DMARC tags: `p=quarantine; pct=100; adkim=s; aspf=s` (rua present, value not recorded)

Pre-existing Resend records (already published before this plan):
- `resend._domainkey.thehudsonfam.com` TXT: `p=MIGfMA0GCSqGSIb3DQEB...` (RSA public key present)
- `send.thehudsonfam.com` MX: `10 feedback-smtp.us-east-1.amazonses.com.` (Resend return path, us-east-1)
- `send.thehudsonfam.com` TXT: `v=spf1 include:amazonses.com ~all`

Resend dashboard (read-only, after the owner signed in):
- thehudsonfam.com already exists. Region us-east-1, provider Cloudflare. Resend domain status: Verified
- The DKIM value in the Resend Records tab matches the published `resend._domainkey` TXT byte for byte
- Resend also lists `mail` CNAME -> `send.forge.rmta.net` (Forge), `links` CNAME -> `links1.resend-dns.com` (tracking subdomain) and root CAA `issue "amazon.com"`. All resolve. The root CAA set also allows letsencrypt.org, so Vercel certificate issuance is unaffected
- Tracking found: open off, click ON (violates D-07)
- Templates page is available on the plan (A7). Existing aliases: none named `verify-email` or `reset-password`, so there is no collision

No DNS work needed: every Resend record is already published and verified. Root MX, SPF and DMARC are untouched.

Owner DNS choice: go (no DNS work needed; the domain was already verified. The only change was turning click tracking off, which the owner approved after a cost/benefit explanation)

## Task 2: Domain verified, tracking off

Click tracking turned off in Resend > Domains > thehudsonfam.com > Configuration, on the owner's explicit yes. Confirmed after a page reload.
Tracking: open off, click off
Resend domain status: Verified

DNS after: no DNS changes were made, so these are the same records as DNS before.
- `resend._domainkey` TXT: `p=MIGfMA0GCSqGSIb3DQEB...` (matches Resend)
- `send.thehudsonfam.com` MX: `10 feedback-smtp.us-east-1.amazonses.com.`; TXT: `v=spf1 include:amazonses.com ~all`
- Root MX, SPF and DMARC are unchanged and identical to DNS before

## Task 3 (early): API key

The owner reported the key already exists (added Jun 1, before this plan). Verified without reading values:
- RESEND_API_KEY Vercel: Production yes, Preview yes (Vercel dashboard env list, read-only)
- RESEND_API_KEY local: present (bun presence check, value never printed)

## Task 3: hello@ routing

hello@ routing: covered by the active Email Routing catch-all rule, which forwards to the owner's inbox. Claude verified it read-only in the Cloudflare dashboard; there is no hello@-specific rule and none is needed. No change was made.

Side finding (not a phase 45 blocker): Email Routing shows 27 of 27 messages "Delivery failed" over the last 7 days. All 27 are Google's daily DMARC aggregate report to the `rua` address, retried repeatedly. The rejection is Gmail `421 4.7.28` (rate-limited forwarded mail). SPF, DKIM and DMARC all pass on those messages. Transactional mail from Resend goes straight to recipients and does not pass through this forwarding. Replies to hello@ do pass through it and could hit the same Gmail throttle. Logged for the owner.

No secrets recorded: `grep -cE 're_[A-Za-z0-9]{8,}'` on this file is 0.

## Outcome

- The Resend domain was already Verified. No DNS changes were made; root MX, SPF and DMARC are untouched.
- Click tracking was turned off on the owner's go; open tracking was already off (D-07 satisfied).
- RESEND_API_KEY is present locally and in Vercel Production + Preview.
- The Templates page is available. 45-09 can build `verify-email` and `reset-password`.

## Key scope check (2026-12-13, closes T-45-36)

Resend > API Keys, read-only: the key the app uses (created 2026-12-13 when the owner replaced the stale one during 45-10) has permission "Sending access" and domain thehudsonfam.com. No token recorded.
