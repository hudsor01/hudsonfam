# Family tree: issues

## Round 5: end-to-end test, 2026-12-30

Tested after PR #59 (Central time): the live site signed out and its records, read only; everything that saves, on a local copy. Chromium, WebKit and Firefox; five phone sizes, 320 px, wide screen, rotation and resizing; forced colours, more contrast, large text, no JavaScript, slow connection; odd input, expired sign-in, replayed saves, two windows. Nothing was saved to the live tree. Items 49 to 73 and 75 are fixed on `fix/family-tree-round-5`; how, where it differs from the suggestion:

- 52: all nine cards would only fit a phone at a size nobody can read. It opens where the most cards are whole: five, with none cut, from 375 px wide (four at 320 px).
- 56: a sideways swipe moves the chart, a pinch zooms about ten times faster than before. Scrolling up and down still zooms, as the hint says.
- 72: always A to Z now, with no switch. Someone who changed their surname is listed under both.
- 73: the title changes in the browser. A preview of a shared link still shows the page's own title, as the page does not read who is open on the server.

### Fix first

- [x] **49. The "Living" mark is sent to every visitor.** The editor says "Not shown on the public page". It is not on screen, but the page's source carries it for all 31 people marked. Remove it from what visitors are sent.
- [x] **50. No reminder when adding a child with an exact birthday.** "The year alone is safer" appears only once Living is switched on, and it starts off. A child born 4 March 2015 was saved to the public page without a word. Also show it for anyone born in the last 110 years with no death.
- [x] **51. If the sign-in runs out while editing, what was typed is lost.** Save goes to the sign-in page with "Something went wrong". Keep the form open, say so, and let the owner sign in in another tab.
- [x] **52. On a phone the opening chart shows 3 of its 9 cards whole,** at every size tested, and cuts names at the edge. Fit the three generations, or start centred on one couple's line.
- [x] **53. Impossible dates are accepted.** "45 June 1931" and the year 9999 save without a question when the parent has no dates. "12345" is read as 1234, and the header then says "back to about 1234". Refuse a day or month that doesn't exist, a year in the future, and digits that aren't a four-digit year.

### Public page

- [x] **54. Search does not find husbands and wives.** 14 people have a spouse recorded by name only; searching for that name says 0 people. Match it and show whose spouse they are.
- [x] **55. Resizing the window can push the open person off the chart.** From 1440 to 800 px wide, their card ends up outside while the panel stays open. Turning a phone is fine.
- [x] **56. Trackpads:** a sideways swipe does nothing and a pinch barely zooms (12% for 20 steps, simulated). Swipe should move the chart and pinch should zoom faster.
- [x] **57. The right mouse button drags the chart.** Only the main button should.
- [x] **58. Small phones:** at 320 px the hint covers two cards and the Fit button. With the panel open, Zoom in is cut off there and on a 375 x 553 screen (iPhone SE).
- [x] **59. With forced colours (Windows high contrast), nothing shows which of Chart, People or Method is chosen.**
- [x] **60. A larger text setting in the browser is only half followed.** Some text doubles and some, such as names in the lists, notes and the buttons, stays small, because it is set in pixels.
- [x] **61. A very long word or web address runs out of the panel,** which then scrolls sideways.
- [x] **62. Screen readers meet a stray "Command Palette" heading** at the end of every page. Site-wide, not only the tree.

### Editor

- [x] **63. Contact details get through in some forms:** ten digits with no spaces, a seven-digit number and a street address are all saved. Numbers with dashes or brackets are refused correctly.
- [x] **64. The keyboard position is lost after deleting someone.** Move to a parent's card.
- [x] **65. Back after deleting someone** returns to their address with no panel and no "isn't in the tree" notice.
- [x] **66. "Changes saved" covers part of Save and Cancel** if another form is opened within a few seconds, on a computer. On a phone it sits below them.
- [x] **67. On a phone, pressing People with a form open** marks People as chosen but the form still covers it.
- [x] **68. If someone is deleted in another window while being edited,** the message says to refresh, which loses what was typed. Same idea as 46.

- [x] **75. The whole tree went blank while the editor downloaded,** the first time Edit was pressed. Found while fixing 55.

### Improvements

- [x] **69. Nothing on the chart says there is more above.** It opens on 3 of 11 generations and the only clue is the small Depth slider. Mark cards whose parents are hidden, and open them with a press.
- [x] **70. Fill in the other parent when adding a child** to someone who has children with only one person. Today it starts as "Not recorded", which is easy to miss and splits the family into two brackets.
- [x] **71. "M. JIM JOHNSON" on a card reads like an initial.** The line is in capitals. Use "Married Jim Johnson" in normal letters.
- [x] **72. The People tab lists the largest family first,** so a name has to be hunted for. Offer A to Z. Women are listed only under their married name; list the birth name too.
- [x] **73. Every person's page has the same title,** so browser history, bookmarks and shared links can't be told apart. Put the name in it, and add a Copy link button to the panel. The page also has no preferred ("canonical") address for search engines.

### For the owner

- [ ] **74. One entry born after 1925 has no death date and is not marked Living.** Turn it on, or add the date.
- 42 (the Sasser dates) and 43 (the sitemap) are still open.
- 35 people have no dates and 9 have nothing under "What the records show". Everyone has at least one source.

### Worked

- Same results in Chromium, WebKit and Firefox: wheel zoom, drag, Fit, panel, Escape, arrow keys, search, Back.
- Slow phone connection: main content at 1.2 s, nothing jumps, zooming at full depth stays at 60 frames a second. Without JavaScript the opening chart is still drawn.
- Editor: add, edit, delete, undo, Enter to save, save with no change, no parent, unsaved-edit warnings, Firefox editing.
- Access: a save replayed by a signed-out visitor or a family member is refused, and nothing changes.
- Live: 107 people, identical to the original records, no page errors.

Not tested: a real iPhone or trackpad, a real screen reader, printing from a phone. Source links were not opened again; they were checked in round 3.

## Round 4: retest after editing moved into the tree, 2026-12-30

44 to 48 are fixed on branch `fix/family-tree-editor-scroll`. The text describes how things were.

- [x] **44. Scrolling to the end of the edit form scrolled the whole page into blank space.** Hidden labels and inputs in the form were placed against the page, not the form's own scrolling box, and stretched it by up to 1,600 px.
- [x] **45. The keyboard position was lost** after closing Recent changes, or choosing "Keep editing" or "Go back" in a warning.
- [x] **46. When someone was changed in another window,** the form said to refresh, which would lose what was typed. It now keeps it and offers "Load the latest".
- [x] **47. The two parent boxes were announced only as "Parent",** without who is chosen.
- [x] **48. A moderate advisory in `minimatch`** (GHSA-p9q2-3w37-w9wr), used only by the lint tool. Updated in the lockfile.

Not explained: once, on a first run, the "Is this right?" question did not appear within 7 seconds. It appeared every time after, including from a clean start.

## Round 3: full retest, 2026-12-30

Tested (Central time) after PR #56: the live site in the owner's Chrome and in Chromium and WebKit (phone, tablet, landscape, touch, keyboard, slow connection, axe accessibility check), and the editor on a local copy with test data. Nothing was saved to the live tree. 19 to 41 are fixed on branch `fix/family-tree-round-3`; 42 and 43 are for the owner. The text below describes how things were.

### Fix first

- [x] **19. Search misses people unless the words are typed exactly as written.** "robert hudson" finds no one, because the entries have a middle name or initial. Same in the People tab and the editor's list. The parent picker already matches word by word (`matchNames`): use it in all three.
- [x] **20. The person panel leaves out the husband or wife.** The card says "m. <name>", the panel never does (`DetailPanel.tsx`). 14 people have a spouse recorded; for 8 of them the panel shows nothing about a marriage at all.
- [x] **21. On a phone, the panel hides the card you tapped.** It covers most of the chart, and tapping outside does not close it. In WebKit the page behind also shows through the panel text (`bg-paper/95`).
- [x] **22. The chart is hard to use from a keyboard.** At full depth it takes 108 presses of Tab to get from Depth to the zoom buttons. Arrow keys do nothing, Escape does not close the panel, and after Close the keyboard position is lost.
- [x] **23. Opening someone does not change the address.** A person can't be shared by copying it, and Back leaves the tree instead of going to the previous person. `?person=` links already work.

### Public page

- [x] **24. Screen readers get the wrong Depth and no selection.** The slider reads "4" while the page says "6 gens"; the selected card is not marked and the panel has no name.
- [x] **25. Low contrast** (4.5:1 is the minimum for small text). White on terracotta, such as the selected tab, and small terracotta headings are 3.93:1. "Sign In" in the menu is 2.08:1. These are site-wide colours.
- [x] **26. The hint is wrong on touch screens:** it says "scroll to zoom" and "click". Dragging and pinching both work.
- [x] **27. Very little chart on a sideways phone or at 200% browser zoom:** about 213 and 245 px high, two rows of cards. The header and footer take the rest.
- [x] **28. The People search is cleared** after opening someone, so going through several matches means typing it again each time.
- [x] **29. A shared link shows the general site preview,** "The Hudson Family, Photos and memories…", not the family tree.
- [x] **30. A link to someone no longer in the tree** opens the normal chart without saying so.
- [x] **31. One long name is cut though the card has room:** the last letters, "V" for the fifth, are lost (`cardName` counts letters, not width).

### Editor

- [x] **32. The same person can be added twice.** An exact name under the same parent is accepted without a warning.
- [x] **33. Unlikely dates are accepted.** A parent aged 1 or 115 at the birth passes. A child older than the parent is refused correctly. Warn, don't block: old records can be odd.
- [x] **34. Save is far away on a phone:** about 3,000 px below the top of the form. Keep it in view.
- [x] **35. After Edit from the tree, saving goes to the editor's list,** not back to that person in the tree.
- [x] **36. "Add source" does not move to the new boxes,** so they have to be clicked. "Add note" uses the same code.
- [x] **37. An editor page for someone who doesn't exist** shows the public "Page Not Found" inside the dashboard, with a second site header and no way back to the editor.
- [x] **38. Browser Back does not ask about unsaved edits.** Forward brings the draft back, so little is lost.
- [x] **39. Breadcrumbs are built incorrectly for screen readers** (list items outside their list). Affects the whole dashboard.

### Improvements

- [x] **40. List brothers and sisters in the panel,** next to parents and children.
- [x] **41. Printing:** today it cuts the chart off at the right and prints the buttons and slider. Print the whole chart on one page.

### For the owner

- [ ] **42. One date to check.** Joseph Sasser's death is 16 December 1806, but James Gale Hale Sasser is recorded as his son, born 1810. Not a site fault; the records need a look.
- [ ] **43. The family tree is not in the sitemap** given to search engines, although every other public section checked is. Decide whether to add it.

### Worked

Opening on 3 generations, Depth, zoom, Fit, drag, pinch, hover label, tabs keeping the view, the button strip, parent and child links, Edit link only for the owner. Editor: add, edit, double-click on Save, saving while offline (draft kept), too-long and blank names, missing year, no parent, death before birth. No sideways scrolling on a phone and no console errors on live.

Speed on a slow phone connection: main content at 1.8 s, nothing jumps while loading, zooming stays smooth at full depth.

Source links: 16 of 27 answered an automated check. The other 11 are on sites that refuse one; 6 of those were opened in Chrome and all work, 5 were not opened.

Live tree: 107 people, all identical to the original records.

### How they were fixed, and the limits

- Terracotta is slightly darker across the whole site (`#c0673f` to `#ad5833`), so small text in it is 4.55:1 or better. The three email templates in `docs/email-templates/` match, but the copies hosted at Resend keep the old colour until they are uploaded again.
- The panel also lists who someone had children with. It does not call them a spouse, because the records do not always say so.
- Unlikely details are questioned once, when they are entered: a parent under 13, a mother over 55, a father over 80, a birth after a parent's death, or the same name twice under one parent. What is already in the tree is not questioned.
- Asking before the browser's Back needs a browser with the Navigation API. Elsewhere Back still leaves, and Forward brings the draft back.
- Printing uses the depth on screen. With every generation shown, one page is too small to read on paper; save it as a PDF and zoom in. Printing from an iPhone was not tested.
- Found while fixing: pressing Back again within a fifth of a second of "Keep editing" left the dialog behind its own backdrop, where it could not be clicked. Fixed in the shared dialog.
- The accessibility check still flags some card labels. That is a false alarm: it joins the lines on a card without a space.

## Round 2: 2026-12-30, fixed in PR #56

- [x] Names too small when opening someone far back.
- [x] Chart left tiny, with the wrong person's panel, after lowering Depth.
- [x] Switching tabs lost the zoom and position.
- [x] Zoom buttons covered cards.

## Round 1: live Chrome test, 2026-12-29, fixed in PR #55

Tested 2026-12-29 (Central) on production, signed in as the owner, Chrome at 1680 px wide.
All fixed, except 17, which was not a bug. The text below describes how things were. Paths: editor = `src/app/(dashboard)/dashboard/family-tree/`, tree = `src/components/family-tree/`.

### Fix first

- [x] **1. Unsaved edits are lost without a warning.** Reloading the edit page discards the form silently. Clicking away gives no warning either, though Back restores the draft. Cause: no unsaved-changes guard anywhere in `src`.
- [x] **2. Some text is too pale to read comfortably** (4.5:1 is the minimum for small text). "born …" on chart cards 2.24:1 (`fill-gold`, `FamilyChart.tsx:409`); footer link 2.08:1 (`text-accent/70`, `(public)/layout.tsx:101`, every public page); `text-dim` 2.99:1 (counts in the People tab, last line of Method).
- [x] **3. An old Undo comes back after a later change.** After delete, undo, delete again, both deletions offer Undo. The older one is out of date. Cause: `canUndo` in `store.ts` only compares the person's current state, not whether a newer change exists.
- [x] **4. Delete is offered when it will be refused.** For someone with children, the dialog says they leave the tree right away and only refuses after Delete is pressed. It should say so up front (`delete-person.tsx`).

### Editor

- [x] **5. Parent search matches too loosely.** "angela" also lists Elizabeth Garlington. Cause: the picker's default fuzzy matching, which also searches the hidden id (`parent-picker.tsx`).
- [x] **6. "Changes saved" appears when nothing changed.** No history entry is added, so only the message is wrong (`person-form.tsx:64`).
- [x] **7. Source boxes change width when an error shows.** Likely cause: the source grid has no fixed columns, so they size to their content (`person-form.tsx:242`).
- [x] **8. Recent changes are vague.** "Edited <name>" does not say what changed, names are not links, and "Undid: Deleted <name>" reads badly (`actions.ts:117`, `:158`).
- [x] **9. The "Living" switch has no visible effect.** It is saved and checked against "Died", but the public page never uses it. Explain it or remove it.
- [x] **10. Side panel: hover looks the same as the current page,** so two items can look selected (`sidebar.tsx:477`, both use `sidebar-accent`). Affects the whole dashboard.

### Public page

- [x] **11. The hint text overlaps cards** at the bottom left of the chart (`FamilyChart.tsx:314`, no background).
- [x] **12. The opening view cuts off the bottom row of cards** on a 1680 x 968 screen.
- [x] **13. "Fit" makes names unreadable** on a tree this wide: cards become slivers.
- [x] **14. Moving Depth resets zoom and position** (`settle` runs on every layout change, `FamilyChart.tsx:103`).
- [x] **15. The person panel stays open on the Method tab,** where it is unrelated to the text and narrows it.
- [x] **16. No way to edit from the tree.** The owner has to go back to the editor and search for the person again.

### Speed

Nothing in the family tree was slow.

| Action | Time |
|---|---|
| Public page, main content shown | 0.33 s |
| Edit page, main content shown | 0.40 s |
| Add: message / back at the list | 0.37 s / 0.59 s |
| Save: message / back at the list | 0.23 s / 0.44 s |
| Delete: message / back at the list | 0.21 s / 0.43 s |
| Undo: message | 0.15 s |
| Zooming, per frame | 10 ms typical, 13 ms worst |

- [x] **17. Not a bug: side panel links are requested twice.** The two requests fetch different parts of each page, its outline and then its content. That is how Next.js loads links in advance.
- [x] **18. Recent photos on the dashboard overview appear late** on first load: two of the four were blank for a moment. Not timed.

### Limits of the fixes

- 12: the chart now opens on 3 generations (owner decision 2026-12-29), which fit on a desktop screen. With Depth at its maximum, the newest rows are still below the edge on screens under about 900 px tall.
- 13: the whole tree still can't be readable at once. Pointing at a card now shows the name and dates at normal size.
- 2: fixed in the tree and the footers. Other pages still use the same pale colours (`text-dim`, `text-accent`), including "Sign In" in the public menu.

### Worked

Search (name and nickname), add, edit, delete, undo, view in tree, picking parents, People and Method tabs, depth, zoom, fit, drag, links between relatives. Refused correctly: no name, a date without a year, a phone number in a note, a `javascript:` address, removing the only parent, deleting someone with children. The root person has no Delete button. No console errors in the pages checked.

Not tested: phone width in Chrome (it would not resize the page that small).

Final state: 107 people, all identical to the original records. Seven test entries ("Zz Test …") remain under Recent changes.
