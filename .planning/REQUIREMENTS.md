# Requirements: thehudsonfam.com — v8.0 Family Stories

**Defined:** 2026-12-30
**Core Value:** A single home for the Hudson family — content for everyone, and Grandma Hudson's recipes preserved and made readable for even the oldest relatives.
**Source:** site audit 2026-12-30. The owner chose recommendations 1, 2, 3, 4 and 7 and all the smaller fixes.

**Milestone-wide constraints**
- Nothing sent in by anyone but the owner becomes public until the owner approves it.
- No contact details are asked for or shown. No street addresses, phone numbers or email addresses in public photo details, memories or names.
- The family tree rules in CLAUDE.md stand. `people.ts` is not changed, and the chart's layout and constants are not changed.
- No new paid service, no third-party CAPTCHA, no extra setup for the owner beyond approving the work.
- Every production database change needs its own go from the owner before it runs.
- Pages must work for older relatives: readable text, large tap targets, plain words, usable on a phone from 375 px wide.
- Every phase ends green (`bun run lint`, `bun run typecheck`, `bun run test`, build, `bun audit`) and is checked in a browser at desktop and phone size. Each phase ships as its own pull request.

## v8.0 Requirements

### In Memory — MEM

- [x] **MEM-01**: A visitor to the In Memory page sees all the photos the owner added to it, with the portrait first, and can open each one full size. With only the portrait there, no empty gallery appears.
- [x] **MEM-02**: A visitor can read approved memories on the In Memory page, each with the name of the person who shared it.
- [x] **MEM-03**: A visitor can start sharing a memory or photo of him from the In Memory page, with the form already set to him.
- [x] **MEM-04**: His entry in the family tree links to the In Memory page, and the In Memory page links back to his entry.

### Photo Stories — STORY

- [x] **STORY-01**: The owner can add a caption, a date and a place to any photo. The date can be approximate, such as "about 1985" or "Summer 1992".
- [x] **STORY-02**: A visitor sees a photo's caption, date and place in the photo viewer. A photo with no details shows no empty labels.
- [x] **STORY-03**: The owner can say who is in a photo by picking people from the family tree, or by typing a name for someone who isn't in it.
- [x] **STORY-04**: A visitor sees who is in a photo, and choosing a person from the tree opens their entry there.
- [x] **STORY-05**: A visitor sees a person's photos in their family tree entry.
- [x] **STORY-06**: Editing, deleting or undoing a change to a person in the tree never breaks a photo or shows a wrong name.

### Sharing Without an Account — SHARE

- [x] **SHARE-01**: A visitor can find a "Share a photo or memory" button on the home, photos and In Memory pages and in the menu, and use it without signing in.
- [x] **SHARE-02**: A visitor can send photos, a written memory, or both, with their own name and, if they know it, who, when and where. iPhone photos work.
- [x] **SHARE-03**: A photo or memory waiting for approval can't be seen by anyone but the owner, including through a direct link, the image address or the sitemap.
- [x] **SHARE-04**: After sending, the visitor sees a thank-you that says it will be looked at before it appears. If sending fails, what they typed is still there and the message says what to do.
- [x] **SHARE-05**: Junk is limited without a third-party service: sends are capped per sender and for the whole site, files get the same checks as signed-in uploads, and a flood can't fill storage or block family who are signed in.

### Owner Approval — REVIEW

- [x] **REVIEW-01**: The owner sees how many items are waiting as soon as the dashboard opens, and can go through them in one list.
- [x] **REVIEW-02**: The owner can correct the words, names, date and place, choose an album or the In Memory page, and approve. The item then appears on the site within a minute.
- [x] **REVIEW-03**: The owner can decline an item, which goes to the Trash for 30 days and is then erased, files included.
- [x] **REVIEW-04**: The owner gets at most one email a day, and only when something is waiting.
- [x] **REVIEW-05**: The owner can edit or take down an approved memory at any time.

### Inviting Relatives — INVITE

- [x] **INVITE-01**: Photos from every signed-in person except the owner wait for the owner's approval, and the person who sent them sees "Waiting for approval" on their own.
- [x] **INVITE-02**: An invited relative can go from the invite email to their first photo on a phone without help. The whole path is tested as a new member.
- [x] **INVITE-03**: A signed-in relative lands on a page that says in plain words what they can do, and doesn't show controls they can't use.
- [x] **INVITE-04**: A signed-in relative can add a caption, date, place and people to their own photos before the owner approves them.

### Home Page — HOME

- [x] **HOME-04**: A visitor sees the newest approved photos and memories on the home page, and nothing empty when there are none.
- [x] **HOME-05**: A visitor can go from the home page to the family tree and the In Memory page without opening the menu.

### Audit Fixes — FIX

- [x] **FIX-01**: A link to any public page sent by text or social media shows a picture and that page's own title and description.
- [x] **FIX-02**: The portrait on the In Memory page is described by his name, to screen readers and in link previews.
- [ ] **FIX-03**: The owner can go through the 19 AI-drafted photo descriptions in one sitting and correct each one. None stays marked as not reviewed.
- [x] **FIX-04**: Text shown today in faint gold or pale grey has at least 4.5:1 contrast on every public page and the sign-in pages. The button and link colours stay as they are.
- [x] **FIX-05**: On a phone, the recipes page opens as a short list of categories that expand, instead of about 80 screens. Search, category links and search engines still reach every recipe.
- [x] **FIX-06**: Recipes written as one long paragraph show as separate numbered steps, on screen and in print, with every word unchanged and the recipe files untouched.

## Owner Steps

Only the owner can do these. Only the first one is needed to finish a phase (FIX-03, Phase 51).

- Go through the 19 AI-drafted photo descriptions.
- Choose which photos go on the In Memory page.
- Add captions, dates and names to the existing 19 photos.
- Send about five invites once Phase 55 is live.

## Out of Scope

| Feature | Reason |
|---------|--------|
| Family favorites and the story of the cookbook | Owner decision 2026-12-30: the site already has the 1,000 recipes |
| Menu Making, Menus and Table Service pages, and any scans | Owner decision 2026-12-30, closes FUTURE-03 |
| Making the family tree private | Owner decision 2026-12-29 |
| Public comments or replies | Memories are approved one by one; open comments need constant moderation |
| Face recognition | Tagging is done by hand; no family faces go to an outside service |
| Video and audio uploads | Storage and upload limits; revisit if relatives ask |
| Newsletters or emails to relatives | Only invites and account emails are sent |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| MEM-01 | Phase 51 | Complete |
| MEM-02 | Phase 53 | Complete |
| MEM-03 | Phase 53 | Complete |
| MEM-04 | Phase 51 | Complete |
| STORY-01 | Phase 52 | Complete |
| STORY-02 | Phase 52 | Complete |
| STORY-03 | Phase 52 | Complete |
| STORY-04 | Phase 52 | Complete |
| STORY-05 | Phase 52 | Complete |
| STORY-06 | Phase 52 | Complete |
| SHARE-01 | Phase 53 | Complete |
| SHARE-02 | Phase 53 | Complete |
| SHARE-03 | Phase 53 | Complete |
| SHARE-04 | Phase 53 | Complete |
| SHARE-05 | Phase 53 | Complete |
| REVIEW-01 | Phase 53 | Complete |
| REVIEW-02 | Phase 53 | Complete |
| REVIEW-03 | Phase 53 | Complete |
| REVIEW-04 | Phase 53 | Complete |
| REVIEW-05 | Phase 53 | Complete |
| INVITE-01 | Phase 55 | Complete |
| INVITE-02 | Phase 55 | Complete |
| INVITE-03 | Phase 55 | Complete |
| INVITE-04 | Phase 55 | Complete |
| HOME-04 | Phase 54 | Complete |
| HOME-05 | Phase 54 | Complete |
| FIX-01 | Phase 51 | Complete |
| FIX-02 | Phase 51 | Complete |
| FIX-03 | Phase 51 | Built, owner review pending |
| FIX-04 | Phase 51 | Complete |
| FIX-05 | Phase 51 | Complete |
| FIX-06 | Phase 51 | Complete |

**Coverage:** 32 v8.0 requirements, 32 mapped to exactly one phase, 0 unmapped.

---
*Requirements defined: 2026-12-30*
