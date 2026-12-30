# Family tree: issues from the live Chrome test

Tested 2026-12-29 (Central) on production, signed in as the owner, Chrome at 1680 px wide.
All fixed on branch `fix/family-tree-issues`, except 17, which was not a bug. The text below describes how things were. Paths: editor = `src/app/(dashboard)/dashboard/family-tree/`, tree = `src/components/family-tree/`.

## Fix first

- [x] **1. Unsaved edits are lost without a warning.** Reloading the edit page discards the form silently. Clicking away gives no warning either, though Back restores the draft. Cause: no unsaved-changes guard anywhere in `src`.
- [x] **2. Some text is too pale to read comfortably** (4.5:1 is the minimum for small text). "born …" on chart cards 2.24:1 (`fill-gold`, `FamilyChart.tsx:409`); footer link 2.08:1 (`text-accent/70`, `(public)/layout.tsx:101`, every public page); `text-dim` 2.99:1 (counts in the People tab, last line of Method).
- [x] **3. An old Undo comes back after a later change.** After delete, undo, delete again, both deletions offer Undo. The older one is out of date. Cause: `canUndo` in `store.ts` only compares the person's current state, not whether a newer change exists.
- [x] **4. Delete is offered when it will be refused.** For someone with children, the dialog says they leave the tree right away and only refuses after Delete is pressed. It should say so up front (`delete-person.tsx`).

## Editor

- [x] **5. Parent search matches too loosely.** "angela" also lists Elizabeth Garlington. Cause: the picker's default fuzzy matching, which also searches the hidden id (`parent-picker.tsx`).
- [x] **6. "Changes saved" appears when nothing changed.** No history entry is added, so only the message is wrong (`person-form.tsx:64`).
- [x] **7. Source boxes change width when an error shows.** Likely cause: the source grid has no fixed columns, so they size to their content (`person-form.tsx:242`).
- [x] **8. Recent changes are vague.** "Edited <name>" does not say what changed, names are not links, and "Undid: Deleted <name>" reads badly (`actions.ts:117`, `:158`).
- [x] **9. The "Living" switch has no visible effect.** It is saved and checked against "Died", but the public page never uses it. Explain it or remove it.
- [x] **10. Side panel: hover looks the same as the current page,** so two items can look selected (`sidebar.tsx:477`, both use `sidebar-accent`). Affects the whole dashboard.

## Public page

- [x] **11. The hint text overlaps cards** at the bottom left of the chart (`FamilyChart.tsx:314`, no background).
- [x] **12. The opening view cuts off the bottom row of cards** on a 1680 x 968 screen.
- [x] **13. "Fit" makes names unreadable** on a tree this wide: cards become slivers.
- [x] **14. Moving Depth resets zoom and position** (`settle` runs on every layout change, `FamilyChart.tsx:103`).
- [x] **15. The person panel stays open on the Method tab,** where it is unrelated to the text and narrows it.
- [x] **16. No way to edit from the tree.** The owner has to go back to the editor and search for the person again.

## Speed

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

## Limits of the fixes

- 12: the opening view shows every generation on screens about 900 px tall or more. On shorter screens and phones the newest rows are still below the edge, because shrinking further would make names unreadable.
- 13: the whole tree still can't be readable at once. Pointing at a card now shows the name and dates at normal size.
- 2: fixed in the tree and the footers. Other pages still use the same pale colours (`text-dim`, `text-accent`), including "Sign In" in the public menu.

## Worked

Search (name and nickname), add, edit, delete, undo, view in tree, picking parents, People and Method tabs, depth, zoom, fit, drag, links between relatives. Refused correctly: no name, a date without a year, a phone number in a note, a `javascript:` address, removing the only parent, deleting someone with children. The root person has no Delete button. No console errors in the pages checked.

Not tested: phone width in Chrome (it would not resize the page that small).

Final state: 107 people, all identical to the original records. Seven test entries ("Zz Test …") remain under Recent changes.
